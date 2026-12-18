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
  expenses: FormControl<Expenses | null>;
  imageFile: FormControl<File | null>;
}>;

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
export class AddUnitsComponent implements OnInit {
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
    expenses: this.formBuilder.control<Expenses | null>(null),
    imageFile: this.formBuilder.control<File | null>(
      null,
      this.imageFileValidator,
    ),
  });

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.socket.disconnect();
    });
  }

  onFormSubmit(): void {
    if (this.salesForm.invalid) {
      this.salesForm.markAllAsTouched();
      return;
    }

    this.isLoadingResults.set(true);
    const raw = this.salesForm.getRawValue();
    const unitCode = raw.unitCode.trim();

    this.checkUnitCode(unitCode, raw);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.salesForm.controls.imageFile.setValue(file);
    this.salesForm.controls.imageFile.markAsDirty();
    this.salesForm.controls.imageFile.updateValueAndValidity();
  }

  private checkUnitCode(
    unitCode: string,
    raw: ReturnType<AddUnitForm['getRawValue']>,
  ): void {
    this.api.getUnitsByUnitCode(unitCode).subscribe({
      next: (result: unknown) => {
        const matches = Array.isArray(result) ? (result as Units[]) : [];
        if (matches.length > 0) {
          this.isLoadingResults.set(false);
          this.existingUnitCode = matches[0]?.unitCode;
          const codeCtrl = this.salesForm.controls.unitCode;
          codeCtrl.updateValueAndValidity();
          codeCtrl.markAsTouched();
          return;
        }

        this.existingUnitCode = undefined;
        this.salesForm.controls.unitCode.updateValueAndValidity({
          emitEvent: false,
        });

        const selectedFile = raw.imageFile;
        const expenses: Expenses[] = Array.isArray(raw.expenses)
          ? (raw.expenses as Expenses[])
          : [];

        const unitPayload = Object.assign(new Units(), {
          id: '',
          unitCode,
          makeAndModel: raw.makeAndModel.trim(),
          bodyType: raw.bodyType.trim(),
          chasisCode: raw.chasisCode.trim(),
          status: 'available',
          expenses,
          imageFile: { id: '', imageUrl: '', uploaded: null, unitCode },
        });

        this.api.addUnits(unitPayload).subscribe({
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

            if (selectedFile) {
              this.saveImageFile(id, selectedFile, unitCode);
              return;
            }

            this.isLoadingResults.set(false);
            this.snackBar.open(`Unit ${unitCode} added successfully`, 'Close', {
              duration: 5000,
            });
            this.dialogRef.close(true);
            this.router.navigate(['/unit-details', id]);
          },
          error: (err: unknown) => {
            console.error(err);
            this.isLoadingResults.set(false);
            this.snackBar.open('Error adding unit', 'Close', {
              duration: 3000,
            });
          },
        });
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

  private unitCodeExistsValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const normalizedExisting = this.existingUnitCode?.trim().toLowerCase();
      if (!normalizedExisting) {
        return null;
      }
      const value = String(control.value ?? '')
        .trim()
        .toLowerCase();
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

    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      return { invalidFileType: true };
    }
    return null;
  }

  private saveImageFile(unitId: string, file: File, unitCode: string): void {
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
        this.snackBar.open(`Unit ${unitCode} added successfully`, 'Close', {
          duration: 5000,
        });
        this.dialogRef.close(true);

        if (body?._id) {
          this.router.navigate(['/unit-details', unitId], {
            queryParams: { imgId: body._id },
          });
        } else {
          this.router.navigate(['/unit-details', unitId]);
        }
      },
      error: (err: unknown) => {
        console.error(err);
        this.isLoadingResults.set(false);
        this.snackBar.open('Unit added, but image upload failed', 'Close', {
          duration: 3000,
        });
        this.dialogRef.close(true);
        this.router.navigate(['/unit-details', unitId]);
      },
    });
  }
}
