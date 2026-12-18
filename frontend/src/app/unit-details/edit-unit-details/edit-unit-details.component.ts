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
import { HttpEventType, HttpResponse } from '@angular/common/http';
import { ApiService } from '../../api.service';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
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

  readonly salesForm: EditUnitForm = this.formBuilder.group({
    unitCode: this.formBuilder.control('', Validators.required),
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
    this.api.getUnitsById(id).subscribe({
      next: (unitData: Units & { _id?: string }) => {
        this._id = unitData._id ?? unitData.id ?? id;
        this.salesForm.patchValue({
          unitCode: unitData.unitCode ?? '',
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

    this.isLoadingResults.set(true);
    const raw = this.salesForm.getRawValue();
    const expenses = Array.isArray(raw.expenses)
      ? (raw.expenses as Expenses[])
      : undefined;

    const payload: UpdateUnitPayload = {
      unitCode: raw.unitCode.trim(),
      makeAndModel: raw.makeAndModel.trim(),
      bodyType: raw.bodyType.trim(),
      chasisCode: raw.chasisCode.trim(),
      status: raw.status,
      ...(expenses !== undefined ? { expenses } : {}),
    };

    if (raw.imageFile) {
      payload.imageFile = raw.imageFile;
    }

    this.saveUnitUpdate(payload, raw.imageFile);
  }

  private saveUnitUpdate(
    payload: UpdateUnitPayload,
    selectedFile: File | null,
  ): void {
    this.api.updateUnits(this._id, payload as unknown as Units).subscribe({
      next: (res: Units & { _id?: string }) => {
        const unitId = res?._id ?? res?.id ?? this._id;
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

    this.api.addGallery(galleryMeta, file, unitId).subscribe({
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
