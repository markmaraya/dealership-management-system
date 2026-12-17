import { environment } from '../../../environments/environment';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { io } from 'socket.io-client';
import { Router } from '@angular/router';
import { ApiService } from '../../api.service';
import {
  UntypedFormControl,
  FormGroupDirective,
  UntypedFormBuilder,
  UntypedFormGroup,
  NgForm,
  Validators,
  AbstractControl,
  ValidationErrors,
  FormsModule,
  ReactiveFormsModule,
} from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Expenses } from '../../models/expenses';
import { Gallery } from '../../models/gallery';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { Units } from '../../models/units';

/** Error when invalid control is dirty, touched, or submitted. */
export class MyErrorStateMatcher implements ErrorStateMatcher {
  isErrorState(
    control: UntypedFormControl | null,
    form: FormGroupDirective | NgForm | null,
  ): boolean {
    const isSubmitted = form && form.submitted;
    return !!(
      control &&
      control.invalid &&
      (control.dirty || control.touched || isSubmitted)
    );
  }
}

@Component({
  selector: 'app-add-units',
  templateUrl: './add-units.component.html',
  styleUrls: ['./add-units.component.scss'],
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
  private readonly formBuilder = inject(UntypedFormBuilder);
  private readonly dialogRef = inject(MatDialogRef<AddUnitsComponent>);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly isLoadingResults = signal(false);

  socket = io(environment.apiUrl);
  salesForm!: UntypedFormGroup;
  matcher = new MyErrorStateMatcher();

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.socket.disconnect();
    });

    this.salesForm = this.formBuilder.group({
      unitCode: [null, Validators.required],
      makeAndModel: [null, Validators.required],
      bodyType: [null, Validators.required],
      chasisCode: [null, Validators.required],
      status: ['available'],
      expenses: [null],
      imageFile: [null, [this.imageFileValidator]],
    });
  }

  onFormSubmit() {
    if (this.salesForm.invalid) {
      this.salesForm.markAllAsTouched();
      return;
    }

    this.isLoadingResults.set(true);
    const raw = this.salesForm.value;
    const unitCode = String(raw.unitCode ?? '').trim();

    this.checkUnitCode(unitCode, raw);
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.salesForm.patchValue({ imageFile: file });
    this.salesForm.get('imageFile')?.markAsDirty();
  }

  private checkUnitCode(unitCode: string, raw: any) {
    this.api.getUnitsByUnitCode(unitCode).subscribe({
      next: (result: any) => {
        const matches = Array.isArray(result) ? result : [];
        if (matches.length > 0) {
          this.isLoadingResults.set(false);
          const codeCtrl = this.salesForm.get('unitCode');
          codeCtrl?.addValidators(
            this.unitCodeExistsValidator(matches[0]?.unitCode),
          );
          codeCtrl?.updateValueAndValidity();
          codeCtrl?.markAsTouched();
          return;
        }

        const selectedFile =
          raw.imageFile instanceof File ? raw.imageFile : null;
        const unitPayload = {
          unitCode,
          makeAndModel: raw.makeAndModel,
          bodyType: raw.bodyType,
          chasisCode: raw.chasisCode,
          status: 'available',
          expenses: raw.expenses ?? new Expenses(),
        } as Units;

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
      error: (err: any) => {
        console.error(err);
        this.isLoadingResults.set(false);
        this.snackBar.open('Failed to verify unit code', 'Close', {
          duration: 3000,
        });
      },
    });
  }

  private unitCodeExistsValidator(existingCode?: string) {
    const normalizedExisting = existingCode?.trim().toLowerCase();
    return (control: AbstractControl): ValidationErrors | null => {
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

  private imageFileValidator(control: AbstractControl) {
    const file = control.value;
    if (!(file instanceof File)) {
      return null;
    }

    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      return { invalidFileType: true };
    }
    return null;
  }

  private saveImageFile(unitId: string, file: File, unitCode: string) {
    const galleryMeta = {
      id: '',
      imageUrl: '',
      uploaded: new Date(),
      unitCode: unitId,
    } as Gallery;

    this.api.addGallery(galleryMeta, file, unitId).subscribe({
      next: (res: any) => {
        this.isLoadingResults.set(false);
        this.snackBar.open(`Unit ${unitCode} added successfully`, 'Close', {
          duration: 5000,
        });
        this.dialogRef.close(true);
        if (res?.body?._id) {
          this.router.navigate(['/unit-details', unitId], {
            queryParams: { imgId: res.body._id },
          });
        } else {
          this.router.navigate(['/unit-details', unitId]);
        }
      },
      error: (err: any) => {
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
