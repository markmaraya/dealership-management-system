import { environment } from '../../../environments/environment';
import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { Units } from '../../models/units';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';

@Component({
    selector: 'app-print-unit-details',
    templateUrl: './print-unit-details.component.html',
    styleUrls: ['./print-unit-details.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [
        CommonModule,
        MatCardModule,
        MatTableModule,
        MatSortModule,
        DecimalPipe,
        DatePipe,
    ]
})
export class PrintUnitDetailsComponent {
  readonly units = input.required<Units>();
  readonly showExpenses = input<number>(0);
  readonly total = input<number>(0);

  environmentApiUrl = environment.apiUrl;
  printDisplayedColumns: string[] = [
    'amount',
    'description',
    'encodedBy',
    'dateEncoded',
  ];
}
