import { environment } from '../../../environments/environment';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { io } from 'socket.io-client';
import { Router } from '@angular/router';
import {
  HttpErrorResponse,
  HttpEventType,
  HttpResponse,
} from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from '../../api.service';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatOptionModule } from '@angular/material/core';
import {
  MatDialogRef,
  MAT_DIALOG_DATA,
  MatDialogModule,
} from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { Expenses } from '../../models/expenses';
import { Gallery } from '../../models/gallery';
import { Units } from '../../models/units';

export interface EditUnitDialogData {
  _id?: string;
}

type EditUnitForm = FormGroup<{
  unitCode: FormControl<string>;
  makeAndModel: FormControl<string>;
  bodyType: FormControl<string>;
  chasisCode: FormControl<string>;
  status: FormControl<string>;
  expenses: FormControl<Expenses | null>;
  imageFile: FormControl<File | null>;
}>;

type UpdateUnitPayload = Omit<Partial<Units>, 'imageFile'> & {
  imageFile?: File;
};

const normalizeUnitCode = (value: string | null | undefined): string =>
  (value ?? '').trim().toUpperCase();

@Component({
  selector: 'app-edit-unit-details',
  templateUrl: './edit-unit-details.component.html',
  styleUrls: ['./edit-unit-details.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogModule,
    FormsModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatOptionModule,
    MatIconModule,
    MatButtonModule,
  ],
})
export class EditUnitDetailsComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly dialogRef = inject(MatDialogRef<EditUnitDetailsComponent>);
  readonly snackBar = inject(MatSnackBar);
  readonly data = inject<EditUnitDialogData>(MAT_DIALOG_DATA);

  readonly isLoadingResults = signal(false);

  private readonly socket = io(environment.apiUrl);
  private originalUnitCode = '';
  private existingUnitCode: string | undefined;

  private readonly unitCodeValidators: ValidatorFn[] = [
    Validators.required,
    this.unitCodeExistsValidator(),
  ];

  readonly salesForm: EditUnitForm = this.formBuilder.group({
    unitCode: this.formBuilder.control('', this.unitCodeValidators),
    makeAndModel: this.formBuilder.control('', Validators.required),
    bodyType: this.formBuilder.control('', Validators.required),
    chasisCode: this.formBuilder.control('', Validators.required),
    status: this.formBuilder.control('available', Validators.required),
    expenses: this.formBuilder.control<Expenses | null>(null),
    imageFile: this.formBuilder.control<File | null>(
      null,
      this.imageFileValidator,
    ),
  });

  _id = '';
  unitCodeExist = false;

  constructor() {
    this.salesForm.controls.unitCode.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        if (
          this.existingUnitCode &&
          normalizeUnitCode(value) !== this.existingUnitCode
        ) {
          this.existingUnitCode = undefined;
          this.unitCodeExist = false;
          this.salesForm.controls.unitCode.updateValueAndValidity({
            emitEvent: false,
          });
        }
      });
  }

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.socket.disconnect();
    });

    this._id = this.data?._id ?? '';
    if (this._id) {
      this.getUnitsById(this._id);
    }
  }

  getUnitsById(id: string): void {
    this.isLoadingResults.set(true);
    this.api
      .getUnitsById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (unitData: Units & { _id?: string }) => {
          this._id = unitData._id ?? unitData.id ?? id;
          const normalizedCode = normalizeUnitCode(unitData.unitCode);
          this.originalUnitCode = normalizedCode;
          this.existingUnitCode = undefined;
          this.unitCodeExist = false;

          this.salesForm.patchValue({
            unitCode: normalizedCode,
            makeAndModel: unitData.makeAndModel ?? '',
            bodyType: unitData.bodyType ?? '',
            chasisCode: unitData.chasisCode ?? '',
            status: unitData.status || 'available',
            expenses: null,
            imageFile: null,
          });
          this.isLoadingResults.set(false);
        },
        error: (err: unknown) => {
          console.error(err);
          this.isLoadingResults.set(false);
          this.snackBar.open('Failed to load unit details', 'Close', {
            duration: 3000,
          });
        },
      });
  }

  onFormSubmit(): void {
    if (this.salesForm.invalid) {
      this.salesForm.markAllAsTouched();
      return;
    }

    const raw = this.salesForm.getRawValue();
    const unitCode = normalizeUnitCode(raw.unitCode);
    const expenses = Array.isArray(raw.expenses)
      ? (raw.expenses as Expenses[])
      : undefined;

    const payload: UpdateUnitPayload = {
      unitCode,
      makeAndModel: raw.makeAndModel.trim(),
      bodyType: raw.bodyType.trim(),
      chasisCode: raw.chasisCode.trim(),
      status: raw.status,
      ...(expenses !== undefined ? { expenses } : {}),
    };

    if (raw.imageFile) {
      payload.imageFile = raw.imageFile;
    }

    this.salesForm.controls.unitCode.setValue(unitCode, { emitEvent: false });

    const currentId = String(this._id ?? this.data?._id ?? '').trim();
    if (!currentId || unitCode === this.originalUnitCode) {
      this.existingUnitCode = undefined;
      this.unitCodeExist = false;
      this.saveUnitUpdate(payload, raw.imageFile);
      return;
    }

    this.isLoadingResults.set(true);
    this.api
      .getUnitsByUnitCode(unitCode)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result: unknown) => {
          const matches = Array.isArray(result) ? (result as Units[]) : [];
          if (this.hasDuplicateUnitCode(matches, currentId)) {
            const conflictingCode = matches[0]?.unitCode ?? unitCode;
            this.markDuplicateUnitCode(conflictingCode);
            return;
          }

          this.existingUnitCode = undefined;
          this.unitCodeExist = false;
          this.salesForm.controls.unitCode.updateValueAndValidity({
            emitEvent: false,
          });
          this.saveUnitUpdate(payload, raw.imageFile);
        },
        error: (err: unknown) => {
          console.error(err);
          this.isLoadingResults.set(false);
          this.snackBar.open('Failed to verify unit code', 'Close', {
            duration: 3000,
          });
        },
      });
  }

  private getUnitId(unit: Partial<Units> & { _id?: string }): string {
    return String(unit?._id ?? unit?.id ?? '').trim();
  }

  private hasDuplicateUnitCode(matches: Units[], currentId: string): boolean {
    const normalizedCurrentId = String(currentId ?? '').trim();
    return matches.some((item) => {
      const matchId = this.getUnitId(item);
      return Boolean(matchId && matchId !== normalizedCurrentId);
    });
  }

  private markDuplicateUnitCode(code: string): void {
    this.isLoadingResults.set(false);
    this.existingUnitCode = normalizeUnitCode(code);
    this.unitCodeExist = true;
    const codeCtrl = this.salesForm.controls.unitCode;
    codeCtrl.updateValueAndValidity();
    codeCtrl.markAsTouched();
  }

  private unitCodeExistsValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const normalizedExisting = normalizeUnitCode(this.existingUnitCode);
      if (!normalizedExisting) {
        return null;
      }
      const value = normalizeUnitCode(String(control.value ?? ''));
      if (!value) {
        return null;
      }
      return value === normalizedExisting ? { unitCodeExists: true } : null;
    };
  }

  private saveUnitUpdate(
    payload: UpdateUnitPayload,
    selectedFile: File | null,
  ): void {
    this.isLoadingResults.set(true);
    this.api
      .updateUnits(this._id, payload as unknown as Units)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res: Units & { _id?: string }) => {
          const unitId = res?._id ?? res?.id ?? this._id;
          this.originalUnitCode = normalizeUnitCode(
            res?.unitCode ?? payload.unitCode,
          );
          this.socket.emit('update-data', res);

          if (selectedFile) {
            this.saveImageFile(unitId, selectedFile);
            return;
          }

          this.isLoadingResults.set(false);
          this.snackBar.open('Unit details updated successfully', 'Close', {
            duration: 5000,
          });
          this.dialogRef.close(true);
        },
        error: (err: unknown) => {
          console.error(err);
          this.isLoadingResults.set(false);

          if (err instanceof HttpErrorResponse && err.status === 409) {
            this.markDuplicateUnitCode(payload.unitCode ?? '');
            this.snackBar.open('Unit code already exists', 'Close', {
              duration: 3000,
            });
            return;
          }

          this.snackBar.open('Error updating unit details', 'Close', {
            duration: 3000,
          });
        },
      });
  }

  onFocusUnitCode(): void {
    this.unitCodeExist = false;
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.salesForm.controls.imageFile.setValue(file);
    this.salesForm.controls.imageFile.markAsDirty();
    this.salesForm.controls.imageFile.updateValueAndValidity();
  }

  private imageFileValidator(
    control: AbstractControl<File | null>,
  ): ValidationErrors | null {
    const file = control.value;
    if (!(file instanceof File)) {
      return null;
    }

    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      return { invalidFileType: true };
    }
    return null;
  }

  private saveImageFile(unitId: string, file: File): void {
    const galleryMeta = {
      id: '',
      imageUrl: '',
      uploaded: new Date(),
      unitCode: unitId,
    } as Gallery;

    this.api
      .addGallery(galleryMeta, file, unitId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (event) => {
          if (
            event.type !== HttpEventType.Response ||
            !(event instanceof HttpResponse)
          ) {
            return;
          }

          const body = event.body as { _id?: string } | null;

          this.isLoadingResults.set(false);
          this.snackBar.open('Unit details updated successfully', 'Close', {
            duration: 5000,
          });

          if (body?._id) {
            this.router.navigate(['/unit-details', unitId], {
              queryParams: { imgId: body._id },
            });
          }

          this.dialogRef.close(true);
        },
        error: (err: unknown) => {
          console.error(err);
          this.isLoadingResults.set(false);
          this.snackBar.open('Unit saved, but image upload failed', 'Close', {
            duration: 3000,
          });
          this.dialogRef.close(true);
        },
      });
  }
}
