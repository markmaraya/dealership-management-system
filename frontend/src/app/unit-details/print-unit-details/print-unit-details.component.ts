import { environment } from '../../../environments/environment';
import { Component, input } from '@angular/core';
import { DecimalPipe, DatePipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatTableModule } from '@angular/material/table';
import { Units } from '../../models/units';

@Component({
  selector: 'app-print-unit-details',
  templateUrl: './print-unit-details.component.html',
  styleUrls: ['./print-unit-details.component.scss'],
  imports: [MatCardModule, MatTableModule, DecimalPipe, DatePipe],
})
export class PrintUnitDetailsComponent {
  readonly units = input.required<Units>();
  readonly showExpenses = input<number>(0);
  readonly total = input<number>(0);

  readonly environmentApiUrl = environment.apiUrl;
  readonly printDisplayedColumns: string[] = [
    'amount',
    'description',
    'encodedBy',
    'dateEncoded',
  ];
}
