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

export interface AddExpenseDialogData {
  _id?: string;
}

type AddExpenseForm = FormGroup<{
  amount: FormControl<string>;
  description: FormControl<string>;
  encodedBy: FormControl<string>;
}>;

@Component({
  selector: 'app-add-expenses',
  templateUrl: './add-expenses.component.html',
  styleUrls: ['./add-expenses.component.scss'],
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
export class AddExpensesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly dialogRef = inject(MatDialogRef<AddExpensesComponent>);
  readonly snackBar = inject(MatSnackBar);
  readonly data = inject<AddExpenseDialogData>(MAT_DIALOG_DATA);

  readonly isLoadingResults = signal(false);

  private readonly socket = io(environment.apiUrl);

  readonly salesForm: AddExpenseForm = this.formBuilder.group({
    amount: this.formBuilder.control('', Validators.required),
    description: this.formBuilder.control('', Validators.required),
    encodedBy: this.formBuilder.control('', Validators.required),
  });

  _id = '';

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.socket.disconnect();
    });

    this._id = this.data?._id ?? '';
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

    const payload: Expenses = Object.assign(new Expenses(), {
      amount: numericAmount,
      description: raw.description.trim(),
      encodedBy: raw.encodedBy.trim(),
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
