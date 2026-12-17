import { environment } from '../../../environments/environment';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { io } from 'socket.io-client';
import { ApiService } from '../../api.service';
import {
  UntypedFormControl,
  FormGroupDirective,
  UntypedFormBuilder,
  UntypedFormGroup,
  NgForm,
  Validators,
  FormsModule,
  ReactiveFormsModule,
} from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import {
  MatDialogRef,
  MAT_DIALOG_DATA,
  MatDialogModule,
} from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { Expenses } from '../../models/expenses';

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
  selector: 'app-add-expenses',
  templateUrl: './add-expenses.component.html',
  styleUrls: ['./add-expenses.component.scss'],
  imports: [
    MatDialogModule,
    FormsModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
  ],
})
export class AddExpensesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly formBuilder = inject(UntypedFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly dialogRef = inject(MatDialogRef<AddExpensesComponent>);
  readonly snackBar = inject(MatSnackBar);
  readonly data = inject<any>(MAT_DIALOG_DATA);

  readonly isLoadingResults = signal(false);

  socket = io(environment.apiUrl);
  salesForm!: UntypedFormGroup;
  _id = '';
  matcher = new MyErrorStateMatcher();

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.socket.disconnect();
    });

    this._id = this.data?._id ?? '';
    this.salesForm = this.formBuilder.group({
      amount: [null, Validators.required],
      description: [null, Validators.required],
      encodedBy: [null, Validators.required],
    });
  }

  onFormSubmit() {
    if (this.salesForm.invalid) {
      this.salesForm.markAllAsTouched();
      return;
    }

    this.isLoadingResults.set(true);
    const raw = this.salesForm.value;
    const payload: Expenses = Object.assign(new Expenses(), {
      amount: Number(raw.amount),
      description: raw.description,
      encodedBy: raw.encodedBy,
      unitCode: this._id,
      dateEncoded: new Date(),
    });

    this.api.addExpenses(payload).subscribe({
      next: (res: Expenses) => {
        const createdId = (res as Expenses & { _id?: string })?._id ?? res?.id;
        if (!createdId) {
          this.isLoadingResults.set(false);
          this.snackBar.open('Error adding expenses', 'Close', {
            duration: 3000,
          });
          return;
        }

        this.isLoadingResults.set(false);
        this.socket.emit('update-data', res);
        this.snackBar.open('Expenses added successfully', 'Close', {
          duration: 5000,
        });
        this.dialogRef.close(true);
      },
      error: (err: unknown) => {
        console.error(err);
        this.isLoadingResults.set(false);
        this.snackBar.open('Error adding expenses', 'Close', {
          duration: 3000,
        });
      },
    });
  }
}
