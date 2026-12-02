import { environment } from '../../../environments/environment';
import {
  Component,
  OnInit,
  AfterViewInit,
  viewChild,
  effect,
  input,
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

import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { io } from 'socket.io-client';
import { ApiService } from '../../api.service';
import { Units } from '../../models/units';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { ErrorStateMatcher, MatOptionModule } from '@angular/material/core';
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
  selector: 'app-sold-units',
  templateUrl: './sold-units.component.html',
  styleUrls: ['./sold-units.component.scss'],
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
  ],
})
export class SoldUnitsComponent implements OnInit, AfterViewInit {
  socket = io(environment.apiUrl);

  readonly paginator = viewChild(MatPaginator);
  readonly sort = viewChild(MatSort);
  readonly q = input<string>('');
  readonly by = input<string>('all');

  salesForm!: UntypedFormGroup;
  unitsForm!: UntypedFormGroup;
  matcher = new MyErrorStateMatcher();
  displayedColumns: string[] = [
    'unitCode',
    'makeAndModel',
    'bodyType',
    'chasisCode',
  ];
  data: any;
  isLoadingResults: boolean = true;
  searchWord: any;
  searchBy: any;
  formOptions: UntypedFormGroup;
  hideRequiredControl = new UntypedFormControl(false);
  floatLabelControl = new UntypedFormControl('auto');
  environmentApiUrl = environment.apiUrl;

  constructor(
    private api: ApiService,
    private fb: UntypedFormBuilder,
    public dialog: MatDialog,
    private router: Router,
    private route: ActivatedRoute,
  ) {
    this.formOptions = fb.group({
      hideRequired: this.hideRequiredControl,
      floatLabel: this.floatLabelControl,
    });

    effect(() => {
      const sort = this.sort();
      const paginator = this.paginator();
      if (this.data && sort) {
        this.data.sort = sort;
      }
      if (this.data && paginator) {
        this.data.paginator = paginator;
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

      if (this.data) {
        this.applyFilter(searchWord, searchBy);
      }
    });
  }

  ngOnInit(): void {
    this.getUnits();

    this.socket.on('update-data', (data: any) => {
      this.getUnits();
    });

    this.initForm();
  }

  ngAfterViewInit(): void {
    const paginator = this.paginator();
    const sort = this.sort();
    if (this.data && paginator && sort) {
      this.data.paginator = paginator;
      this.data.sort = sort;
    }
  }

  getUnits() {
    this.api.getUnits().subscribe(
      (res: any) => {
        const filteredRes: Units[] = res.filter(
          (item: Units) => item.status?.toLowerCase() === 'sold',
        );

        const dataSource = new MatTableDataSource<Units>(filteredRes);
        if (this.sort()) {
          dataSource.sort = this.sort();
        }
        if (this.paginator()) {
          dataSource.paginator = this.paginator();
        }
        this.data = dataSource;

        const searchWord = (
          this.salesForm?.value?.searchWord ??
          this.q() ??
          ''
        ).trim();
        const searchBy = this.salesForm?.value?.searchBy || this.by() || 'all';

        if (searchWord) {
          this.applyFilter(searchWord, searchBy);
        }

        this.isLoadingResults = false;
      },
      (err) => {
        console.log(err);
        this.isLoadingResults = false;
      },
    );
  }

  initForm() {
    this.salesForm = this.fb.group({
      searchWord: [''],
      searchBy: ['all'],
    });
  }

  applyFilter(filterValue: string, searchBy?: any) {
    filterValue = (filterValue || '').trim().toLowerCase();

    this.data.filterPredicate = (data: any, filter: string) => {
      const searchTerms = filter.split(/\s+/);

      return searchTerms.every((term) => {
        switch (searchBy) {
          case 'unitCode':
            return data.unitCode.toLowerCase().includes(term);
          case 'makeAndModel':
            return data.makeAndModel.toLowerCase().includes(term);
          case 'bodyType':
            return data.bodyType.toLowerCase().includes(term);
          case 'chasisCode':
            return data.chasisCode.toLowerCase().includes(term);
          case 'all':
          default:
            return (
              data.unitCode.toLowerCase().includes(term) ||
              data.makeAndModel.toLowerCase().includes(term) ||
              data.bodyType.toLowerCase().includes(term) ||
              data.chasisCode.toLowerCase().includes(term)
            );
        }
      });
    };

    this.data.filter = filterValue;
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

    if (this.data) {
      this.data.filter = '';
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
}
