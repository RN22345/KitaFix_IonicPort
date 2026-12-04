import { inject } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { SignOutService, authMessage } from '@kitafix/accounts';

/** "Sign out" in the account menu of every shell. Call it where inject() works (a field). */
export function signOutFromShell(): () => Promise<void> {
  const session = inject(SignOutService);
  const toasts = inject(ToastController);
  return async () => {
    try {
      await session.signOut();
    } catch (error) {
      const toast = await toasts.create({ message: authMessage(error), color: 'danger', duration: 3000 });
      await toast.present();
    }
  };
}
