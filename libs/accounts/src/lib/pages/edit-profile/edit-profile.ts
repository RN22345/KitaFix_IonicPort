import { Component, ViewChild, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { ProfileService } from '../../services/profile';
import { AccountsAuthService, authMessage } from '../../services/accounts-auth';
import { PhotoCropComponent } from '../../ui/photo-crop.component';
import { getMaxBirthday, MIN_AGE, minAgeValidator } from '../../validators/birthday';
import { NAME_MAX_LENGTH, nameValidator, sanitizeName } from '../../validators/name';
import { AccountIdPipe } from '../../pipes/account-id.pipe';

@Component({
  selector: 'app-edit-profile',
  templateUrl: './edit-profile.html',
  standalone: true,
  imports: [IonContent, IonIcon, PhotoCropComponent, RouterLink, ReactiveFormsModule, AccountIdPipe],
})
export class EditProfilePage {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private profileService = inject(ProfileService);
  private readonly auth = inject(AccountsAuthService);

  get profile() { return this.profileService.profile; }
  photoPreview = signal(this.profile.profilePictureUrl ?? ''); // the picture shown (changes when the user picks a new one)
  selectedPhoto: File | null = null;
  readonly removePhoto = signal(false); // true when the user pressed "Remove photo"
  minAge = MIN_AGE;
  maxBirthday = getMaxBirthday();
  showConfirm = false; // shows the "Save changes?" box
  readonly saving = signal(false);
  readonly saveError = signal('');
  readonly nameSyncFailed = signal(false);

  @ViewChild(PhotoCropComponent) private crop?: PhotoCropComponent;

  ionViewWillEnter() {
    // Ionic can reuse this component: discard the previous entry's snapshot.
    this.form.reset({ firstName: this.profile.firstName, lastName: this.profile.lastName,
      contactNo: this.profile.contactNo, address: this.profile.address || '',
      birthday: this.profile.birthday, gender: this.profile.gender });
    this.photoPreview.set(this.profile.profilePictureUrl || '');
    this.selectedPhoto = null;
    this.removePhoto.set(false);
    this.crop?.close();
    this.showConfirm = false;
    this.saveError.set('');
    this.nameSyncFailed.set(false);
  }

  // The form starts with the saved values. The email is not in the form because it can't be edited
  form = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH), nameValidator]],
    lastName: ['', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH), nameValidator]],
    contactNo: [this.profile.contactNo, [Validators.required, Validators.pattern(/^(\+63|0)9\d{9}$/)]],
    address: [this.profile.address ?? ''],
    birthday: [this.profile.birthday, [Validators.required, minAgeValidator]],
    gender: [this.profile.gender, Validators.required],
  });

  // True when a field has an error AND the user already touched it
  isInvalid(field: string): boolean {
    const control = this.form.get(field);
    return !!control && control.invalid && control.touched;
  }

  // "Use photo" in the crop box: the new picture is uploaded when the user saves
  setPhoto(photo: File) {
    const oldPreview = this.photoPreview();
    if (oldPreview.startsWith('blob:')) URL.revokeObjectURL(oldPreview);
    this.selectedPhoto = photo;
    this.removePhoto.set(false);
    this.photoPreview.set(URL.createObjectURL(photo));
  }

  // "Remove photo" button: the picture is really deleted when the user saves
  onRemovePhoto() {
    this.selectedPhoto = null;
    this.removePhoto.set(!!this.profile.profilePictureUrl); // only needed if a picture was saved before
    this.photoPreview.set('');
  }

  // "Save changes" button: checks the form, then asks the user to confirm
  submit() {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.showConfirm = true;
  }

  // Runs while the user types in a name field: removes characters that are not allowed
  cleanName(event: Event, field: 'firstName' | 'lastName') {
    const input = event.target as HTMLInputElement;
    const cleaned = sanitizeName(input.value);
    if (cleaned !== input.value) input.value = cleaned;
    this.form.controls[field].setValue(cleaned);
  }

  nameError(field: 'firstName' | 'lastName'): string {
    return this.form.controls[field].hasError('required')
      ? 'Required.'
      : 'Use letters, dots and single spaces only.';
  }

  // "Save" inside the confirm box: saves the changes and goes back to the Me page
  async confirmSave() {
    if (this.saving() || this.form.invalid) return;

    const userId = this.profile.id;
    this.saving.set(true);
    this.saveError.set('');

    try {
      // Save the personal information first.
      const synced = await this.auth.saveOwnProfile(
        userId,
        this.form.getRawValue()
      );

      if (this.selectedPhoto) {
        // Upload the new (cropped) profile picture.
        await this.auth.uploadProfilePicture(this.selectedPhoto);
        this.selectedPhoto = null;
      } else if (this.removePhoto()) {
        // The user removed the picture.
        await this.auth.removeProfilePicture();
        this.removePhoto.set(false);
      }

      this.showConfirm = false;

      if (synced === false) {
        this.nameSyncFailed.set(true);
        this.saveError.set(
          'Your profile and picture were saved, but the Auth display name could not be confirmed. Retry name sync to finish.'
        );
        return;
      }

      this.nameSyncFailed.set(false);

      if (!(await this.router.navigate(['/accounts-my-account']))) {
        this.saveError.set(
          'Profile saved, but the page could not be opened. Use Back to profile.'
        );
      }
    } catch (error) {
      console.error('Profile save failed:', error);
      this.saveError.set(authMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  async retryNameSync() {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      if (await this.auth.retryProfileNameSync(this.profile.id)) {
        this.nameSyncFailed.set(false);
        this.saveError.set('');
        await this.router.navigate(['/accounts-my-account']);
      } else this.saveError.set('Your profile is saved. Auth display-name sync is still unconfirmed. Please retry shortly.');
    } catch {
      this.saveError.set('Your profile is saved. Sign in again to retry Auth display-name sync.');
    } finally { this.saving.set(false); }
  }
}
