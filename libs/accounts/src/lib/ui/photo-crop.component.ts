import { Component, computed, output, signal } from '@angular/core';

const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp']; // the storage bucket allows the same
const MAX_PICTURE_SIZE = 12 * 1024 * 1024; // 12 MB
const CROP_BOX = 280; // size of the square crop box on the screen (px)

/**
 * "Adjust photo" box used by Sign up and Edit profile. Put it inside ion-content:
 *   <acc-photo-crop slot="fixed" #crop (cropped)="..." (failed)="..."></acc-photo-crop>
 *   <input type="file" (change)="crop.choose($event)" />
 */
@Component({
  selector: 'acc-photo-crop',
  template: `
    @if (src()) {
      <div class="acc-dialog-backdrop">
        <div class="acc-dialog" role="dialog" aria-modal="true" aria-label="Adjust photo">
          <h2>Adjust photo</h2>
          <p>Drag the picture to move it. Use the slider to zoom.</p>

          <div
            class="acc-crop"
            [style.width.px]="box"
            [style.height.px]="box"
            (pointerdown)="startDrag($event)"
            (pointermove)="drag($event)"
            (pointerup)="dragStart = null"
            (pointercancel)="dragStart = null"
          >
            <img
              class="acc-crop__img"
              [src]="src()"
              alt="Photo to crop"
              draggable="false"
              [style.width.px]="width() * scale()"
              [style.height.px]="height() * scale()"
              [style.left.px]="offsetX()"
              [style.top.px]="offsetY()"
            />
            <!-- The circle shows how the picture will look as an avatar -->
            <div class="acc-crop__circle"></div>
          </div>

          <input
            class="acc-crop__zoom"
            type="range"
            min="1"
            max="3"
            step="0.01"
            [value]="zoom()"
            (input)="setZoom($event)"
            aria-label="Zoom"
          />

          <div class="acc-dialog__actions">
            <button type="button" class="acc-btn acc-btn--outline" (click)="close()">Cancel</button>
            <button type="button" class="acc-btn" (click)="apply()">Use photo</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: `:host { display: contents; }`,
})
export class PhotoCropComponent {
  /** The square picture the user chose (800 x 800 WebP). */
  readonly cropped = output<File>();
  /** Why a picture could not be used. Empty when a new one is picked. */
  readonly failed = output<string>();

  protected readonly box = CROP_BOX;
  protected readonly src = signal(''); // the picture being cropped ('' = the box is closed)
  protected readonly width = signal(0); // real size of the picture
  protected readonly height = signal(0);
  protected readonly zoom = signal(1); // 1 = smallest size that still fills the box
  protected readonly offsetX = signal(0); // where the picture starts inside the box
  protected readonly offsetY = signal(0);
  protected readonly scale = computed(() => {
    const shortSide = Math.min(this.width(), this.height());
    return (shortSide ? CROP_BOX / shortSide : 1) * this.zoom();
  });
  protected dragStart: { px: number; py: number; ox: number; oy: number } | null = null;
  private image: HTMLImageElement | null = null;

  /** Checks the file picked in an <input type="file">, then opens the box. */
  choose(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // so the same file can be picked again
    if (!file) return;
    if (!PICTURE_TYPES.includes(file.type)) return this.failed.emit('Choose a JPG, PNG or WebP picture.');
    if (file.size > MAX_PICTURE_SIZE) return this.failed.emit('The picture must be 12 MB or smaller.');
    this.failed.emit('');

    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      this.image = image;
      this.width.set(image.naturalWidth);
      this.height.set(image.naturalHeight);
      this.zoom.set(1);
      // Start with the picture in the middle of the box
      this.offsetX.set((CROP_BOX - image.naturalWidth * this.scale()) / 2);
      this.offsetY.set((CROP_BOX - image.naturalHeight * this.scale()) / 2);
      this.src.set(url);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      this.failed.emit('The image could not be opened. Try another one.');
    };
    image.src = url;
  }

  close(): void {
    if (this.src()) URL.revokeObjectURL(this.src());
    this.src.set('');
    this.image = null;
    this.dragStart = null;
  }

  protected startDrag(event: PointerEvent): void {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.dragStart = { px: event.clientX, py: event.clientY, ox: this.offsetX(), oy: this.offsetY() };
  }

  protected drag(event: PointerEvent): void {
    if (!this.dragStart) return;
    this.move(
      this.dragStart.ox + event.clientX - this.dragStart.px,
      this.dragStart.oy + event.clientY - this.dragStart.py,
    );
  }

  /** Zooms around the middle of the box. */
  protected setZoom(event: Event): void {
    const centerX = (CROP_BOX / 2 - this.offsetX()) / this.scale();
    const centerY = (CROP_BOX / 2 - this.offsetY()) / this.scale();
    this.zoom.set(Number((event.target as HTMLInputElement).value));
    this.move(CROP_BOX / 2 - centerX * this.scale(), CROP_BOX / 2 - centerY * this.scale());
  }

  /** "Use photo": cuts out the square the user chose. */
  protected async apply(): Promise<void> {
    if (!this.image) return;
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 800;
    const size = CROP_BOX / this.scale();
    canvas
      .getContext('2d')
      ?.drawImage(this.image, -this.offsetX() / this.scale(), -this.offsetY() / this.scale(), size, size, 0, 0, 800, 800);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
    if (blob) this.cropped.emit(new File([blob], 'avatar.webp', { type: 'image/webp' }));
    else this.failed.emit('The picture could not be cropped. Try again.');
    this.close();
  }

  /** Moves the picture, always covering the whole box. */
  private move(x: number, y: number): void {
    this.offsetX.set(Math.min(0, Math.max(CROP_BOX - this.width() * this.scale(), x)));
    this.offsetY.set(Math.min(0, Math.max(CROP_BOX - this.height() * this.scale(), y)));
  }
}
