import { environment } from '../../../environments/environment';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import { MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Expenses } from '../../models/expenses';
import { Gallery } from '../../models/gallery';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { Units } from '../../models/units';

type AddUnitForm = FormGroup<{
  unitCode: FormControl<string>;
  makeAndModel: FormControl<string>;
  bodyType: FormControl<string>;
  chasisCode: FormControl<string>;
  status: FormControl<string>;
  expenses: FormControl<Expenses[]>;
  imageFile: FormControl<File | null>;
}>;

const normalizeUnitCode = (value: string | null | undefined): string =>
  (value ?? '').trim().toUpperCase();

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg']);

@Component({
  selector: 'app-add-units',
  templateUrl: './add-units.component.html',
  styleUrls: ['./add-units.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogModule,
    FormsModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatButtonModule,
  ],
})
export class AddUnitsComponent {
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly dialogRef = inject(MatDialogRef<AddUnitsComponent>);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly isLoadingResults = signal(false);

  private readonly socket = io(environment.apiUrl);
  private existingUnitCode: string | undefined;

  private readonly unitCodeValidators: ValidatorFn[] = [
    Validators.required,
    this.unitCodeExistsValidator(),
  ];

  readonly salesForm: AddUnitForm = this.formBuilder.group({
    unitCode: this.formBuilder.control('', this.unitCodeValidators),
    makeAndModel: this.formBuilder.control('', Validators.required),
    bodyType: this.formBuilder.control('', Validators.required),
    chasisCode: this.formBuilder.control('', Validators.required),
    status: this.formBuilder.control('available'),
    expenses: this.formBuilder.control<Expenses[]>([]),
    imageFile: this.formBuilder.control<File | null>(
      null,
      this.imageFileValidator,
    ),
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.socket.disconnect();
    });

    this.salesForm.controls.unitCode.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        if (
          this.existingUnitCode &&
          normalizeUnitCode(value) !== this.existingUnitCode
        ) {
          this.existingUnitCode = undefined;
          this.salesForm.controls.unitCode.updateValueAndValidity({
            emitEvent: false,
          });
        }
      });
  }

  onFormSubmit(): void {
    if (this.salesForm.invalid) {
      this.salesForm.markAllAsTouched();
      return;
    }

    this.isLoadingResults.set(true);
    const raw = this.salesForm.getRawValue();
    const unitCode = normalizeUnitCode(raw.unitCode);

    this.salesForm.controls.unitCode.setValue(unitCode, { emitEvent: false });
    this.checkUnitCode(unitCode, raw);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    const fileCtrl = this.salesForm.controls.imageFile;
    fileCtrl.setValue(file);
    fileCtrl.markAsDirty();
    fileCtrl.updateValueAndValidity();
  }

  private checkUnitCode(
    unitCode: string,
    raw: ReturnType<AddUnitForm['getRawValue']>,
  ): void {
    this.api
      .getUnitsByUnitCode(unitCode)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result: unknown) => {
          const matches = Array.isArray(result) ? (result as Units[]) : [];
          if (matches.length > 0) {
            this.markDuplicateUnitCode(matches[0]?.unitCode ?? unitCode);
            return;
          }

          this.createUnit(unitCode, raw);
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

  private createUnit(
    unitCode: string,
    raw: ReturnType<AddUnitForm['getRawValue']>,
  ): void {
    const unitPayload = Object.assign(new Units(), {
      id: '',
      unitCode,
      makeAndModel: raw.makeAndModel.trim(),
      bodyType: raw.bodyType.trim(),
      chasisCode: raw.chasisCode.trim(),
      status: 'available',
      expenses: raw.expenses,
      imageFile: { id: '', imageUrl: '', uploaded: null, unitCode },
    });

    this.api
      .addUnits(unitPayload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res: Units) => {
          const id = (res as Units & { _id?: string })?._id ?? res?.id;
          if (!id) {
            this.isLoadingResults.set(false);
            this.snackBar.open('Error adding unit', 'Close', {
              duration: 3000,
            });
            return;
          }

          this.socket.emit('update-data', res);

          if (raw.imageFile) {
            this.saveImageFile(id, raw.imageFile, unitCode);
            return;
          }

          this.finishCreate(id, `Unit ${unitCode} added successfully`, 5000);
        },
        error: (err: unknown) => {
          console.error(err);
          this.isLoadingResults.set(false);

          if (err instanceof HttpErrorResponse && err.status === 409) {
            this.markDuplicateUnitCode(unitCode);
            this.snackBar.open('Unit code already exists', 'Close', {
              duration: 3000,
            });
            return;
          }

          this.snackBar.open('Error adding unit', 'Close', {
            duration: 3000,
          });
        },
      });
  }

  private markDuplicateUnitCode(code: string): void {
    this.isLoadingResults.set(false);
    this.existingUnitCode = normalizeUnitCode(code);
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

  private imageFileValidator(
    control: AbstractControl<File | null>,
  ): ValidationErrors | null {
    const file = control.value;
    if (!(file instanceof File)) {
      return null;
    }

    return ALLOWED_IMAGE_TYPES.has(file.type)
      ? null
      : { invalidFileType: true };
  }

  private saveImageFile(unitId: string, file: File, unitCode: string): void {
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
          this.finishCreate(
            unitId,
            `Unit ${unitCode} added successfully`,
            5000,
            body?._id ? { imgId: body._id } : undefined,
          );
        },
        error: (err: unknown) => {
          console.error(err);
          this.finishCreate(
            unitId,
            'Unit added, but image upload failed',
            3000,
          );
        },
      });
  }

  private finishCreate(
    unitId: string,
    message: string,
    duration: number,
    queryParams?: { imgId: string },
  ): void {
    this.isLoadingResults.set(false);
    this.snackBar.open(message, 'Close', { duration });
    this.dialogRef.close(true);
    this.router.navigate(
      ['/unit-details', unitId],
      queryParams ? { queryParams } : undefined,
    );
  }
}
