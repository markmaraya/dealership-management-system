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
  FormsModule,
  ReactiveFormsModule,
} from '@angular/forms';
import { ErrorStateMatcher, MatOptionModule } from '@angular/material/core';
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
import { Gallery } from '../../models/gallery';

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
  selector: 'app-edit-unit-details',
  templateUrl: './edit-unit-details.component.html',
  styleUrls: ['./edit-unit-details.component.scss'],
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
  private readonly formBuilder = inject(UntypedFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly dialogRef = inject(MatDialogRef<EditUnitDetailsComponent>);
  readonly snackBar = inject(MatSnackBar);
  readonly data = inject<any>(MAT_DIALOG_DATA);

  readonly isLoadingResults = signal(false);

  socket = io(environment.apiUrl);
  salesForm!: UntypedFormGroup;
  _id = '';
  unitCodeExist = false;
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
      status: [null, Validators.required],
      expenses: [null],
      imageFile: [null, [this.imageFileValidator]],
    });

    this._id = this.data?._id ?? '';
    if (this._id) {
      this.getUnitsById(this._id);
    }
  }

  getUnitsById(id: string) {
    this.isLoadingResults.set(true);
    this.api.getUnitsById(id).subscribe({
      next: (unitData: any) => {
        this._id = unitData._id ?? id;
        this.salesForm.patchValue({
          unitCode: unitData.unitCode,
          makeAndModel: unitData.makeAndModel,
          bodyType: unitData.bodyType,
          chasisCode: unitData.chasisCode,
          status: unitData.status || null,
          expenses: null,
          imageFile: null,
        });
        this.isLoadingResults.set(false);
      },
      error: (err: any) => {
        console.error(err);
        this.isLoadingResults.set(false);
        this.snackBar.open('Failed to load unit details', 'Close', {
          duration: 3000,
        });
      },
    });
  }

  onFormSubmit() {
    if (this.salesForm.invalid) {
      this.salesForm.markAllAsTouched();
      return;
    }

    this.isLoadingResults.set(true);
    const raw = this.salesForm.value;
    const payload: any = {
      unitCode: raw.unitCode,
      makeAndModel: raw.makeAndModel,
      bodyType: raw.bodyType,
      chasisCode: raw.chasisCode,
      status: raw.status,
      expenses: raw.expenses,
    };

    if (raw.imageFile instanceof File) {
      payload.imageFile = raw.imageFile;
    }

    this.saveUnitUpdate(payload, raw.imageFile);
  }

  private saveUnitUpdate(payload: any, selectedFile: unknown) {
    this.api.updateUnits(this._id, payload).subscribe({
      next: (res: any) => {
        const unitId = res?._id ?? this._id;
        this.socket.emit('update-data', res);

        if (selectedFile instanceof File) {
          this.saveImageFile(unitId, selectedFile);
          return;
        }

        this.isLoadingResults.set(false);
        this.snackBar.open('Unit details updated successfully', 'Close', {
          duration: 5000,
        });
        this.dialogRef.close(true);
      },
      error: (err: any) => {
        console.error(err);
        this.isLoadingResults.set(false);
        this.snackBar.open('Error updating unit details', 'Close', {
          duration: 3000,
        });
      },
    });
  }

  onFocusUnitCode() {
    this.unitCodeExist = false;
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.salesForm.patchValue({ imageFile: file });
    this.salesForm.get('imageFile')?.markAsDirty();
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

  private saveImageFile(unitId: string, file: File) {
    const galleryMeta = {
      id: '',
      imageUrl: '',
      uploaded: new Date(),
      unitCode: unitId,
    } as Gallery;

    this.api.addGallery(galleryMeta, file, unitId).subscribe({
      next: (res: any) => {
        this.isLoadingResults.set(false);
        this.snackBar.open('Unit details updated successfully', 'Close', {
          duration: 5000,
        });
        if (res?.body?._id) {
          this.router.navigate(['/unit-details', unitId], {
            queryParams: { imgId: res.body._id },
          });
        }
        this.dialogRef.close(true);
      },
      error: (err: any) => {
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
