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
import { ApiService } from '../../api.service';
import {
  FormControl,
  FormGroup,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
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

export interface EditExpenseDialogData {
  unitId?: string;
  expensesId?: string;
}

type EditExpenseForm = FormGroup<{
  amount: FormControl<string>;
  description: FormControl<string>;
  encodedBy: FormControl<string>;
}>;

@Component({
  selector: 'app-edit-expenses',
  templateUrl: './edit-expenses.component.html',
  styleUrls: ['./edit-expenses.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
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
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly dialogRef = inject(MatDialogRef<EditExpensesComponent>);
  readonly snackBar = inject(MatSnackBar);
  readonly data = inject<EditExpenseDialogData>(MAT_DIALOG_DATA);

  readonly isLoadingResults = signal(false);

  private readonly socket = io(environment.apiUrl);

  readonly salesForm: EditExpenseForm = this.formBuilder.group({
    amount: this.formBuilder.control('', Validators.required),
    description: this.formBuilder.control('', Validators.required),
    encodedBy: this.formBuilder.control('', Validators.required),
  });

  unitId = '';
  expensesId = '';

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.socket.disconnect();
    });

    this.unitId = this.data?.unitId ?? '';
    this.expensesId = this.data?.expensesId ?? '';

    if (this.expensesId) {
      this.getExpensesById(this.expensesId);
    }
  }

  getExpensesById(id: string): void {
    this.isLoadingResults.set(true);
    this.api.getExpensesById(id).subscribe({
      next: (expenseData: Expenses) => {
        this.salesForm.patchValue({
          amount:
            expenseData.amount !== undefined && expenseData.amount !== null
              ? String(expenseData.amount)
              : '',
          description: expenseData.description ?? '',
          encodedBy: expenseData.encodedBy ?? '',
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

  onFormSubmit(): void {
    if (this.salesForm.invalid) {
      this.salesForm.markAllAsTouched();
      return;
    }

    this.isLoadingResults.set(true);
    const raw = this.salesForm.getRawValue();
    const numericAmount = Number(raw.amount);

    if (Number.isNaN(numericAmount)) {
      this.isLoadingResults.set(false);
      this.snackBar.open('Please enter a valid amount', 'Close', {
        duration: 3000,
      });
      return;
    }

    const payload = Object.assign(new Expenses(), {
      amount: numericAmount,
      description: raw.description.trim(),
      encodedBy: raw.encodedBy.trim(),
      unitCode: this.unitId,
    });

    this.api.updateExpenses(this.expensesId, payload).subscribe({
      next: (res: Expenses) => {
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
