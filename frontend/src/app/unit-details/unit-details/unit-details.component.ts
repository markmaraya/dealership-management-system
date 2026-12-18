import { environment } from '../../../environments/environment';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { io } from 'socket.io-client';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { Clipboard } from '@angular/cdk/clipboard';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ApiService } from '../../api.service';
import { Units } from '../../models/units';
import { Gallery } from '../../models/gallery';
import { EditUnitDetailsComponent } from '../edit-unit-details/edit-unit-details.component';
import { ConfirmationDialogComponent } from '../../dialog/confirmation-dialog/confirmation-dialog.component';
import { ImagePreviewDialogComponent } from '../../dialog/image-preview-dialog/image-preview-dialog.component';
import { AddExpensesComponent } from '../../expenses/add-expenses/add-expenses.component';
import { EditExpensesComponent } from '../../expenses/edit-expenses/edit-expenses.component';
import { PrintUnitDetailsComponent } from '../print-unit-details/print-unit-details.component';

import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { NgxPrintDirective } from 'ngx-print';

@Component({
  selector: 'app-unit-details',
  templateUrl: './unit-details.component.html',
  styleUrls: ['./unit-details.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DatePipe],
  imports: [
    MatCardModule,
    MatProgressSpinnerModule,
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    NgxPrintDirective,
    MatTooltipModule,
    RouterLink,
    MatTableModule,
    MatSortModule,
    PrintUnitDetailsComponent,
    DecimalPipe,
    DatePipe,
    MatDialogModule,
    MatSnackBarModule,
    MatDividerModule,
  ],
})
export class UnitDetailsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly clipboard = inject(Clipboard);
  private readonly datePipe = inject(DatePipe);
  private readonly destroyRef = inject(DestroyRef);

  readonly dialog = inject(MatDialog);
  readonly snackBar = inject(MatSnackBar);

  readonly id = input<string>('');
  readonly imgId = input<string | undefined>(undefined);

  private readonly socket = io(environment.apiUrl);

  readonly gallery: Gallery = {
    id: '',
    imageUrl: '',
    uploaded: null,
    unitCode: '',
  };
  readonly displayedColumns: string[] = [
    'amount',
    'description',
    'encodedBy',
    'dateEncoded',
    'actions',
  ];
  readonly printDisplayedColumns: string[] = [
    'amount',
    'description',
    'encodedBy',
    'dateEncoded',
  ];
  readonly environmentApiUrl = environment.apiUrl;

  readonly units = signal<Units>({
    id: '',
    unitCode: '',
    makeAndModel: '',
    bodyType: '',
    chasisCode: '',
    status: '',
    expenses: [],
    imageFile: this.gallery,
  });
  readonly isLoadingResults = signal(false);
  readonly showExpenses = computed(() => this.units().expenses?.length ?? 0);

  readonly total = computed(() => {
    const expenses = this.units()?.expenses;
    if (!Array.isArray(expenses)) {
      return 0;
    }

    return expenses.reduce(
      (accum: number, item: { amount?: unknown }) =>
        accum + (Number(item?.amount) || 0),
      0,
    );
  });

  constructor() {
    effect(() => {
      const unitId = this.id();
      const imageId = this.imgId();

      if (!unitId) {
        return;
      }

      untracked(() => {
        this.getUnitsDetails(unitId, imageId);
      });
    });
  }

  ngOnInit(): void {
    const handleUpdateData = () => {
      const unitId = this.id();
      if (unitId) {
        this.getUnitsDetails(unitId, this.imgId());
      }
    };

    this.socket.on('update-data', handleUpdateData);

    this.destroyRef.onDestroy(() => {
      this.socket.off('update-data', handleUpdateData);
      this.socket.disconnect();
    });
  }

  getUnitsDetails(id: string, imgId?: string): void {
    const request$ = this.api.getUnitsById(id, imgId);
    if (!request$) {
      console.error('getUnitsById returned undefined', { id, imgId });
      this.isLoadingResults.set(false);
      return;
    }

    this.isLoadingResults.set(true);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data: unknown) => {
        const unitData = (data ?? {}) as Partial<Units>;
        this.units.set({
          ...(unitData as Units),
          expenses: Array.isArray(unitData.expenses) ? unitData.expenses : [],
        });
        this.getExpenses(id);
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

  deleteUnits(id: string): void {
    this.isLoadingResults.set(true);
    this.api
      .deleteUnits(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.isLoadingResults.set(false);
          if (!res) {
            this.navigateAfterMissingUnit();
            return;
          }

          this.socket.emit('update-data', res);
          this.snackBar.open(
            `Unit ${res.unitCode} removed successfully`,
            'Close',
            { duration: 5000 },
          );
          this.router.navigate(
            res.status?.toLocaleLowerCase() === 'sold'
              ? ['/units/sold-units']
              : ['/units/available-units'],
            { queryParamsHandling: 'preserve' },
          );
        },
        error: (err: unknown) => {
          console.error(err);
          this.isLoadingResults.set(false);

          if (err instanceof HttpErrorResponse && err.status === 404) {
            this.navigateAfterMissingUnit();
            return;
          }

          this.snackBar.open('Error removing unit', 'Close', {
            duration: 3000,
          });
        },
      });
  }

  getExpenses(id: string): void {
    const request$ = this.api.getExpensesByUnitCode(id);
    if (!request$) {
      console.error('getExpensesByUnitCode returned undefined', { id });
      this.units.update((current) => ({ ...current, expenses: [] }));
      this.isLoadingResults.set(false);
      return;
    }

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res: unknown) => {
        this.units.update((current) => ({
          ...current,
          expenses: Array.isArray(res) ? res : [],
        }));
        this.isLoadingResults.set(false);
      },
      error: (err: unknown) => {
        console.error(err);
        this.units.update((current) => ({
          ...current,
          expenses: [],
        }));
        this.isLoadingResults.set(false);
      },
    });
  }

  openAddExpensesDialog(id: string, unitCode: string): void {
    const dialogRef = this.dialog.open(AddExpensesComponent, {
      data: {
        _id: id,
        unitCode,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((added) => {
        if (added) {
          const unitId = id || this.id();
          if (unitId) {
            this.getExpenses(unitId);
          }
        }
      });
  }

  openEditUnitDialog(id: string): void {
    const dialogRef = this.dialog.open(EditUnitDetailsComponent, {
      data: { _id: id },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => {
        if (updated) {
          this.getUnitsDetails(id, this.imgId());
        }
      });
  }

  openDeleteUnitDialog(id: string): void {
    const confirmDialog = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        title: 'Confirm Remove Unit',
        message: `Are you sure you want to remove unit ${this.units().unitCode}?`,
      },
    });

    confirmDialog
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result === true) {
          this.deleteUnits(id);
        }
      });
  }

  openEditExpensesDialog(unitId: string, expenseId: string): void {
    const dialogRef = this.dialog.open(EditExpensesComponent, {
      data: {
        unitId,
        expensesId: expenseId,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => {
        if (updated) {
          const targetUnitId = unitId || this.id();
          if (targetUnitId) {
            this.getExpenses(targetUnitId);
          }
        }
      });
  }

  openDialogDeleteExpenses(id: string): void {
    const confirmDialog = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        title: 'Confirm Remove Expenses',
        message: 'Are you sure you want to remove this expense?',
      },
    });

    confirmDialog
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result === true) {
          this.deleteExpenses(id);
        }
      });
  }

  openImagePreviewDialog(id: string | undefined): void {
    if (!id) {
      return;
    }

    this.dialog.open(ImagePreviewDialogComponent, {
      data: { _id: id },
    });
  }

  deleteExpenses(id: string): void {
    this.isLoadingResults.set(true);
    this.api
      .deleteExpenses(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.isLoadingResults.set(false);
          this.socket.emit('update-data', res);
          this.snackBar.open('Expenses removed successfully', 'Close', {
            duration: 5000,
          });
          const unitId = this.id();
          if (unitId) {
            this.getExpenses(unitId);
          }
        },
        error: (err: unknown) => {
          console.error(err);
          this.isLoadingResults.set(false);
          this.snackBar.open('Error removing expenses', 'Close', {
            duration: 3000,
          });
        },
      });
  }

  copyToClipboard(
    amount: string | number,
    description: string,
    encodedBy: string,
    dateEncoded: string,
  ): void {
    const formattedAmount = String(amount ?? '').toUpperCase();
    const formattedDescription = String(description ?? '').toUpperCase();
    const formattedEncodedBy = String(encodedBy ?? '').toUpperCase();
    const formattedDate = dateEncoded
      ? (this.datePipe.transform(dateEncoded, 'MMM d, y, h:mm:ss a') ?? '')
      : '';

    this.clipboard.copy(
      `${formattedAmount} ${formattedDescription} ${formattedEncodedBy} ${formattedDate}`.trim(),
    );
  }

  private navigateAfterMissingUnit(): void {
    this.snackBar.open('Unit was already removed', 'Close', {
      duration: 3000,
    });
    this.router.navigate(['/units/available-units'], {
      queryParamsHandling: 'preserve',
    });
  }
}
