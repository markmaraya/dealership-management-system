import { environment } from '../../../environments/environment';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  viewChild,
  effect,
  input,
  inject,
  signal,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
} from '@angular/forms';
import { UpperCasePipe } from '@angular/common';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { io } from 'socket.io-client';
import { ApiService } from '../../api.service';
import { Units } from '../../models/units';
import { ConfirmationDialogComponent } from '../../dialog/confirmation-dialog/confirmation-dialog.component';
import { AddUnitsComponent } from '../../unit-details/add-units/add-units.component';

import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatOptionModule } from '@angular/material/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

type SalesSearchForm = FormGroup<{
  searchWord: FormControl<string>;
  searchBy: FormControl<string>;
}>;

@Component({
  selector: 'app-available-units',
  templateUrl: './available-units.component.html',
  styleUrls: ['./available-units.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [UpperCasePipe],
  imports: [
    MatProgressSpinnerModule,
    FormsModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatOptionModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatSortModule,
    RouterLink,
    MatPaginatorModule,
    MatDialogModule,
    MatSnackBarModule,
  ],
})
export class AvailableUnitsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly uppercasePipe = inject(UpperCasePipe);
  private readonly destroyRef = inject(DestroyRef);

  readonly dialog = inject(MatDialog);
  readonly snackBar = inject(MatSnackBar);

  readonly paginator = viewChild(MatPaginator);
  readonly sort = viewChild(MatSort);
  readonly q = input<string>('');
  readonly by = input<string>('all');

  readonly data = signal<MatTableDataSource<Units>>(
    new MatTableDataSource<Units>([]),
  );
  readonly isLoadingResults = signal<boolean>(true);
  readonly searchState = signal({ searchWord: '', searchBy: 'all' });

  private readonly socket = io(environment.apiUrl);

  readonly salesForm: SalesSearchForm = this.fb.group({
    searchWord: this.fb.control(''),
    searchBy: this.fb.control('all'),
  });

  readonly displayedColumns: string[] = [
    'unitCode',
    'makeAndModel',
    'bodyType',
    'chasisCode',
    'actions',
  ];

  constructor() {
    effect(() => {
      const dataSource = this.data();
      const sort = this.sort();
      const paginator = this.paginator();

      if (dataSource && sort) {
        dataSource.sort = sort;
      }
      if (dataSource && paginator) {
        dataSource.paginator = paginator;
      }
    });

    effect(() => {
      const searchWord = this.q() ?? '';
      const searchBy = this.by() || 'all';

      this.searchState.set({ searchWord, searchBy });
      this.salesForm.patchValue({ searchWord, searchBy }, { emitEvent: false });
      this.applyFilter(searchWord, searchBy);
    });
  }

  ngOnInit(): void {
    this.getUnits();

    const handleUpdateData = () => {
      this.getUnits();
    };

    this.socket.on('update-data', handleUpdateData);

    this.destroyRef.onDestroy(() => {
      this.socket.off('update-data', handleUpdateData);
      this.socket.disconnect();
    });
  }

  getUnits(): void {
    this.isLoadingResults.set(true);

    this.api.getUnits().subscribe({
      next: (res: Units[]) => {
        const filteredRes = res.filter(
          (item) => item.status?.toLowerCase() === 'available',
        );

        const dataSource = new MatTableDataSource<Units>(filteredRes);
        this.data.set(dataSource);

        const { searchWord, searchBy } = this.searchState();
        const trimmedSearch = searchWord.trim();

        if (trimmedSearch) {
          this.applyFilter(trimmedSearch, searchBy || 'all');
        }

        this.isLoadingResults.set(false);
      },
      error: (err: unknown) => {
        console.error(err);
        this.isLoadingResults.set(false);
        this.snackBar.open('Failed to load available units', 'Close', {
          duration: 3000,
        });
      },
    });
  }

  applyFilter(filterValue: string, searchBy?: string): void {
    const dataSource = this.data();
    if (!dataSource) {
      return;
    }

    const normalizedFilter = (filterValue || '').trim().toLowerCase();

    dataSource.filterPredicate = (unit: Units, filter: string) => {
      const searchTerms = filter.split(/\s+/).filter(Boolean);
      const unitCode = (unit.unitCode ?? '').toLowerCase();
      const makeAndModel = (unit.makeAndModel ?? '').toLowerCase();
      const bodyType = (unit.bodyType ?? '').toLowerCase();
      const chasisCode = (unit.chasisCode ?? '').toLowerCase();

      return searchTerms.every((term) => {
        switch (searchBy) {
          case 'unitCode':
            return unitCode.includes(term);
          case 'makeAndModel':
            return makeAndModel.includes(term);
          case 'bodyType':
            return bodyType.includes(term);
          case 'chasisCode':
            return chasisCode.includes(term);
          case 'all':
          default:
            return (
              unitCode.includes(term) ||
              makeAndModel.includes(term) ||
              bodyType.includes(term) ||
              chasisCode.includes(term)
            );
        }
      });
    };

    dataSource.filter = normalizedFilter;
  }

  onFormSubmit(): void {
    const { searchWord, searchBy } = this.salesForm.getRawValue();
    const rawValue = searchWord.trim();
    const normalizedBy = searchBy || 'all';

    if (!rawValue) {
      return;
    }

    this.searchState.set({ searchWord: rawValue, searchBy: normalizedBy });
    this.applyFilter(rawValue, normalizedBy);

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: rawValue,
        by: normalizedBy === 'all' ? null : normalizedBy,
      },
      queryParamsHandling: 'merge',
    });
  }

  clearSearch(): void {
    this.salesForm.reset({
      searchWord: '',
      searchBy: 'all',
    });
    this.salesForm.markAsPristine();
    this.salesForm.markAsUntouched();
    this.searchState.set({ searchWord: '', searchBy: 'all' });

    const dataSource = this.data();
    if (dataSource) {
      dataSource.filter = '';
    }

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: null,
        by: null,
      },
      queryParamsHandling: 'merge',
    });
  }

  openMarkAsSoldDialog(id: string, unit: string): void {
    const confirmDialog = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        title: 'Mark Unit as Sold',
        message: `Confirm unit "${this.uppercasePipe.transform(unit)}" as sold?`,
      },
    });
    confirmDialog.afterClosed().subscribe((result) => {
      if (result === true) {
        this.setStatusToSold(id);
      }
    });
  }

  addNewUnit(): void {
    const dialogRef = this.dialog.open(AddUnitsComponent);
    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.getUnits();
      }
    });
  }

  private setStatusToSold(id: string): void {
    this.isLoadingResults.set(true);

    this.api.getUnitsById(id).subscribe({
      next: (result: Units & { _id?: string }) => {
        const updatedUnit: Units = {
          id: result.id ?? result._id ?? id,
          unitCode: result.unitCode ?? '',
          makeAndModel: result.makeAndModel ?? '',
          bodyType: result.bodyType ?? '',
          chasisCode: result.chasisCode ?? '',
          status: 'Sold',
          expenses: result.expenses ?? [],
          imageFile: result.imageFile,
        };

        this.api.updateUnits(id, updatedUnit).subscribe({
          next: (res: Units) => {
            this.isLoadingResults.set(false);
            this.socket.emit('update-data', res);
            this.snackBar.open(
              `Unit ${result.unitCode} marked as sold successfully`,
              'Close',
              { duration: 5000 },
            );
            this.getUnits();
          },
          error: (err: unknown) => {
            console.error(err);
            this.isLoadingResults.set(false);
            this.snackBar.open('Error marking unit as sold', 'Close', {
              duration: 3000,
            });
          },
        });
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
}
