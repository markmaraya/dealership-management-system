import { environment } from '../../../environments/environment';
import {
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
  UntypedFormControl,
  FormGroupDirective,
  UntypedFormBuilder,
  UntypedFormGroup,
  NgForm,
  FormsModule,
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
import { ErrorStateMatcher, MatOptionModule } from '@angular/material/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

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
  selector: 'app-available-units',
  templateUrl: './available-units.component.html',
  styleUrls: ['./available-units.component.scss'],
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
  private readonly fb = inject(UntypedFormBuilder);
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

  socket = io(environment.apiUrl);

  salesForm!: UntypedFormGroup;
  unitsForm!: UntypedFormGroup;
  matcher = new MyErrorStateMatcher();
  hideRequiredControl = new UntypedFormControl(false);
  floatLabelControl = new UntypedFormControl('auto');

  displayedColumns: string[] = [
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

      if (this.salesForm) {
        this.salesForm.patchValue(
          { searchWord, searchBy },
          { emitEvent: false },
        );
      }

      if (this.data()) {
        this.applyFilter(searchWord, searchBy);
      }
    });
  }

  ngOnInit(): void {
    this.initForm();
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

  getUnits() {
    this.isLoadingResults.set(true);

    this.api.getUnits().subscribe({
      next: (res: any) => {
        const filteredRes: Units[] = res.filter(
          (item: Units) => item.status?.toLowerCase() === 'available',
        );

        const dataSource = new MatTableDataSource<Units>(filteredRes);
        this.data.set(dataSource);

        const searchWord = (
          this.salesForm?.value?.searchWord ??
          this.q() ??
          ''
        ).trim();
        const searchBy = this.salesForm?.value?.searchBy || this.by() || 'all';

        if (searchWord) {
          this.applyFilter(searchWord, searchBy);
        }

        this.isLoadingResults.set(false);
      },
      error: (err) => {
        console.error(err);
        this.isLoadingResults.set(false);
        this.snackBar.open('Failed to load available units', 'Close', {
          duration: 3000,
        });
      },
    });
  }

  initForm() {
    this.salesForm = this.fb.group({
      searchWord: [''],
      searchBy: ['all'],
    });
  }

  applyFilter(filterValue: string, searchBy?: string) {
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

  onFormSubmit() {
    const rawValue = (this.salesForm.value.searchWord ?? '').trim();
    const searchBy = this.salesForm.value.searchBy || 'all';

    if (!rawValue) {
      return;
    }

    this.applyFilter(rawValue, searchBy);

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: rawValue,
        by: searchBy === 'all' ? null : searchBy,
      },
      queryParamsHandling: 'merge',
    });
  }

  clearSearch() {
    this.salesForm.reset({
      searchWord: '',
      searchBy: 'all',
    });
    this.salesForm.markAsPristine();
    this.salesForm.markAsUntouched();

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

  openMarkAsSoldDialog(id: any, unit: string) {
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

  addNewUnit() {
    this.dialog.open(AddUnitsComponent);
  }

  private setStatusToSold(id: string): void {
    this.isLoadingResults.set(true);

    this.api.getUnitsById(id).subscribe({
      next: (result: any) => {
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
          next: (res: any) => {
            this.isLoadingResults.set(false);
            this.socket.emit('update-data', res);
            this.snackBar.open(
              `Unit ${result.unitCode} marked as sold successfully`,
              'Close',
              { duration: 5000 },
            );
            this.getUnits();
          },
          error: (err: any) => {
            console.error(err);
            this.isLoadingResults.set(false);
            this.snackBar.open('Error marking unit as sold', 'Close', {
              duration: 3000,
            });
          },
        });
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
}
