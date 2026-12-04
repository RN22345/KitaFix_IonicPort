import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { AccountsAuthService, authMessage } from '../../services/accounts-auth';
import { getPasswordRules, passwordPolicy, passwordsMatch } from '../../validators/password';
import { PhotoCropComponent } from '../../ui/photo-crop.component';
import { MIN_AGE, getMaxBirthday, minAgeValidator } from '../../validators/birthday';
import { NAME_MAX_LENGTH, nameValidator, sanitizeName } from '../../validators/name';

// Change this every time the Terms and Privacy Notice text changes
const TERMS_VERSION = '2026-11-03';

@Component({
  selector: 'app-signup',
  templateUrl: './signup.page.html',
  standalone: true,
  imports: [IonContent, IonIcon, PhotoCropComponent, RouterLink, ReactiveFormsModule],
})
export class SignupPage {
  private fb = inject(FormBuilder);
  private router = inject(Router);

  private auth = inject(AccountsAuthService);
  busy = signal(false);
  submitted = false;
  error = signal('');

  minAge = MIN_AGE;
  maxBirthday = getMaxBirthday(); // latest date the birthday picker allows
  showPassword = false;
  photoFile: File | null = null; // the picture the user chose (saved after the email is verified)
  photoPreview = signal(''); // the same picture, shown on screen (empty = none)
  photoError = signal(''); // shown when the chosen file is not allowed
  showTerms = signal(false); // shows the "Terms and Privacy Notice" box

  // The signup form. Every field is required except the profile picture
  form = this.fb.nonNullable.group(
    {
      firstName: ['', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH), nameValidator]],
      lastName: ['', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH), nameValidator]],
      email: ['', [Validators.required, Validators.email]],
      contactNo: ['', [Validators.required, Validators.pattern(/^(\+63|0)9\d{9}$/)]], // PH mobile number
      address: ['', Validators.required],
      birthday: ['', [Validators.required, minAgeValidator]],
      gender: ['', Validators.required],
      password: ['', [Validators.required, passwordPolicy]],
      confirmPassword: ['', Validators.required],
      agree: [false, Validators.requiredTrue],
    },
    { validators: passwordsMatch },
  );

  // The password checklist (8+ characters, 1 uppercase, 1 special character)
  get passwordRules() {
    return getPasswordRules(this.form.controls.password.value);
  }

  // True when the two passwords are different and the user already touched "confirm"
  get passwordsDontMatch(): boolean {
    return this.form.hasError('mismatch') && this.form.controls.confirmPassword.touched;
  }

  // True when a field has an error AND the user already touched it
  isInvalid(field: string): boolean {
    const control = this.form.get(field);
    return !!control && control.invalid && control.touched;
  }

  // "Use photo" in the crop box: keeps the picture until the account exists
  setPhoto(photo: File) {
    this.forgetPreview();
    this.photoFile = photo;
    this.photoPreview.set(URL.createObjectURL(photo));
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

  // "Remove photo" button: forgets the picture the user chose
  removePhoto() {
    this.forgetPreview();
    this.photoFile = null;
    this.photoPreview.set('');
    this.photoError.set('');
  }

  private forgetPreview() {
    if (this.photoPreview()) URL.revokeObjectURL(this.photoPreview());
  }

  openTerms() {
    this.showTerms.set(true);
  }

  // "I agree" inside the terms box: ticks the checkbox and closes the box
  acceptTerms() {
    this.form.controls.agree.setValue(true);
    this.form.controls.agree.markAsTouched();
    this.showTerms.set(false);
  }

  // Runs when the form is submitted
  async submit() {
    if (this.busy() || this.submitted) return;
    this.error.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched(); // show the errors on every invalid field
      return;
    }
    this.busy.set(true);
    const input = this.form.getRawValue();
    try {
      // The picture is passed along, and saved once the user has a session (after the code is verified)
      const hasSession = await this.auth.register(input, this.photoFile, TERMS_VERSION);
      this.submitted = true;
      this.form.controls.password.reset('');
      this.form.controls.confirmPassword.reset('');
      if (hasSession) {
        // Email confirmation is off: the signup already created a session. Remove it so the user logs in themselves.
        await this.auth.logout();
        await this.router.navigate(['/accounts-login'], {
          replaceUrl: true,
          state: { accountCreated: true },
        });
      } else {
        await this.router.navigate(['/accounts-verify-email'], {
          state: {
            email: input.email.trim(),
            purpose: 'signup',
            sentAt: Date.now(),
          },
          replaceUrl: true,
        });
      }
    } catch (error) {
      this.error.set(this.submitted
        ? 'Registration was accepted, but your account could not be opened. Return to Log in; do not register again.'
        : authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
