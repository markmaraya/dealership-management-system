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
  selector: 'app-edit-expenses',
  templateUrl: './edit-expenses.component.html',
  styleUrls: ['./edit-expenses.component.scss'],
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
export class EditExpensesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly formBuilder = inject(UntypedFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly dialogRef = inject(MatDialogRef<EditExpensesComponent>);
  readonly snackBar = inject(MatSnackBar);
  readonly data = inject<any>(MAT_DIALOG_DATA);

  readonly isLoadingResults = signal(false);

  socket = io(environment.apiUrl);
  salesForm!: UntypedFormGroup;
  unitId = '';
  expensesId = '';
  matcher = new MyErrorStateMatcher();

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.socket.disconnect();
    });

    this.unitId = this.data?.unitId ?? '';
    this.expensesId = this.data?.expensesId ?? '';

    this.salesForm = this.formBuilder.group({
      amount: [null, Validators.required],
      description: [null, Validators.required],
      encodedBy: [null, Validators.required],
    });

    if (this.expensesId) {
      this.getExpensesById(this.expensesId);
    }
  }

  getExpensesById(id: string) {
    this.isLoadingResults.set(true);
    this.api.getExpensesById(id).subscribe({
      next: (expenseData: any) => {
        this.salesForm.patchValue({
          amount: expenseData.amount,
          description: expenseData.description,
          encodedBy: expenseData.encodedBy,
        });
        this.isLoadingResults.set(false);
      },
      error: (err: unknown) => {
        console.error(err);
        this.isLoadingResults.set(false);
        this.snackBar.open('Failed to load expense details', 'Close', {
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
    const payload = Object.assign(new Expenses(), {
      amount: Number(raw.amount),
      description: raw.description,
      encodedBy: raw.encodedBy,
      unitCode: this.unitId,
    });

    this.api.updateExpenses(this.expensesId, payload).subscribe({
      next: (res: any) => {
        this.isLoadingResults.set(false);
        this.socket.emit('update-data', res);
        this.snackBar.open('Expenses updated successfully', 'Close', {
          duration: 5000,
        });
        this.dialogRef.close(true);
      },
      error: (err: unknown) => {
        console.error(err);
        this.isLoadingResults.set(false);
        this.snackBar.open('Error updating expenses', 'Close', {
          duration: 3000,
        });
      },
    });
  }
}
