import { environment } from '../../../environments/environment';
import { Component, OnInit, inject, signal } from '@angular/core';
import {
  MatDialogRef,
  MAT_DIALOG_DATA,
  MatDialogModule,
} from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ApiService } from '../../api.service';
import { Gallery } from '../../models/gallery';

import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

export interface ImagePreviewDialogData {
  _id?: string;
}

@Component({
  selector: 'app-image-preview-dialog',
  templateUrl: './image-preview-dialog.component.html',
  styleUrls: ['./image-preview-dialog.component.scss'],
  imports: [MatButtonModule, MatDialogModule, MatIconModule, MatSnackBarModule],
})
export class ImagePreviewDialogComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly snackBar = inject(MatSnackBar);

  readonly dialogRef = inject(MatDialogRef<ImagePreviewDialogComponent>);
  readonly data = inject<ImagePreviewDialogData>(MAT_DIALOG_DATA);
  readonly environmentApiUrl = environment.apiUrl;

  readonly gallery = signal<Gallery>({
    id: '',
    imageUrl: '',
    uploaded: null,
    unitCode: '',
  });

  ngOnInit(): void {
    const id = this.data?._id;
    if (id) {
      this.getImageById(id);
    }
  }

  getImageById(id: string): void {
    this.api.getGalleryById(id).subscribe({
      next: (data: Gallery) => {
        if (data) {
          this.gallery.set(data);
        }
      },
      error: (err: unknown) => {
        console.error(err);
        this.snackBar.open('Failed to load image preview', 'Close', {
          duration: 3000,
        });
      },
    });
  }
}
