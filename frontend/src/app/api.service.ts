import { environment } from '../environments/environment';
import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import {
  HttpClient,
  HttpErrorResponse,
  HttpEvent,
  HttpHeaders,
  HttpParams,
  HttpRequest,
} from '@angular/common/http';
import { catchError, tap } from 'rxjs/operators';
import { Units } from './models/units';
import { Expenses } from './models/expenses';
import { Gallery } from './models/gallery';

const httpOptions = {
  headers: new HttpHeaders({ 'Content-Type': 'application/json' }),
};
const apiUrl = `${environment.apiUrl}/api`;
const galleryUrl = `${environment.apiUrl}/gallery`;

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private readonly http = inject(HttpClient);

  private handleError(operation: string) {
    return (error: HttpErrorResponse): Observable<never> => {
      console.error(`${operation} failed:`, error);
      return throwError(
        () => new Error(`Failed during ${operation}. Please try again.`),
      );
    };
  }

  private handleGalleryError(error: HttpErrorResponse): Observable<never> {
    if (error.error instanceof ErrorEvent) {
      console.error('Gallery error:', error.error.message);
    } else {
      console.error(
        `Gallery backend returned code ${error.status}, body was:`,
        error.error,
      );
    }
    return throwError(
      () => new Error('Something bad happened; please try again later.'),
    );
  }

  // Units

  getUnits(): Observable<Units[]> {
    return this.http.get<Units[]>(apiUrl).pipe(
      tap(() => console.log('Fetched Units')),
      catchError(this.handleError('getUnits')),
    );
  }

  getUnitsById(id: string, imgId?: string): Observable<Units> {
    let params = new HttpParams();
    if (imgId) {
      params = params.set('imgId', imgId);
    }

    return this.http.get<Units>(`${apiUrl}/${id}`, { params }).pipe(
      tap(() => console.log(`Fetched Units id=${id}`)),
      catchError(this.handleError(`getUnitsById id=${id}`)),
    );
  }

  getUnitsByUnitCode(unitCode: string): Observable<Units> {
    return this.http.get<Units>(`${apiUrl}/unitCode/${unitCode}`).pipe(
      tap(() => console.log(`Fetched Unit unitCode=${unitCode}`)),
      catchError(this.handleError(`getUnitsByUnitCode unitCode=${unitCode}`)),
    );
  }

  addUnits(units: Units): Observable<Units> {
    return this.http.post<Units>(apiUrl, units, httpOptions).pipe(
      tap((created) => console.log(`Added Units w/ id=${created.id}`)),
      catchError(this.handleError('addUnits')),
    );
  }

  updateUnits(id: string, units: Partial<Units> | Units): Observable<Units> {
    return this.http.put<Units>(`${apiUrl}/${id}`, units, httpOptions).pipe(
      tap(() => console.log(`Updated Units id=${id}`)),
      catchError(this.handleError('updateUnits')),
    );
  }

  deleteUnits(id: string): Observable<Units> {
    return this.http.delete<Units>(`${apiUrl}/${id}`, httpOptions).pipe(
      tap(() => console.log(`Deleted Units id=${id}`)),
      catchError(this.handleError('deleteUnits')),
    );
  }

  // Expenses

  getExpensesByUnitCode(unitCode: string): Observable<Expenses[]> {
    return this.http.get<Expenses[]>(`${apiUrl}/expenses/${unitCode}`).pipe(
      tap(() => console.log(`Fetched Expenses unitCode=${unitCode}`)),
      catchError(
        this.handleError(`getExpensesByUnitCode unitCode=${unitCode}`),
      ),
    );
  }

  getExpensesById(id: string): Observable<Expenses> {
    return this.http.get<Expenses>(`${apiUrl}/expenses/id/${id}`).pipe(
      tap(() => console.log(`Fetched Expenses id=${id}`)),
      catchError(this.handleError(`getExpensesById id=${id}`)),
    );
  }

  addExpenses(expenses: Expenses): Observable<Expenses> {
    return this.http
      .post<Expenses>(`${apiUrl}/expenses`, expenses, httpOptions)
      .pipe(
        tap((created) => console.log(`Added Expenses w/ id=${created.id}`)),
        catchError(this.handleError('addExpenses')),
      );
  }

  updateExpenses(
    id: string,
    expenses: Partial<Expenses> | Expenses,
  ): Observable<Expenses> {
    return this.http
      .put<Expenses>(`${apiUrl}/expenses/${id}`, expenses, httpOptions)
      .pipe(
        tap(() => console.log(`Updated Expenses id=${id}`)),
        catchError(this.handleError('updateExpenses')),
      );
  }

  deleteExpenses(id: string): Observable<Expenses> {
    return this.http
      .delete<Expenses>(`${apiUrl}/expenses/${id}`, httpOptions)
      .pipe(
        tap(() => console.log(`Deleted Expenses id=${id}`)),
        catchError(this.handleError('deleteExpenses')),
      );
  }

  // Gallery

  getGalleryById(id: string): Observable<Gallery> {
    return this.http
      .get<Gallery>(`${galleryUrl}/${id}`)
      .pipe(catchError(this.handleGalleryError));
  }

  addGallery(
    _gallery: Gallery,
    file: File,
    id: string,
  ): Observable<HttpEvent<unknown>> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('unitCode', id);

    const req = new HttpRequest('POST', galleryUrl, formData, {
      reportProgress: true,
    });

    return this.http.request(req);
  }
}
