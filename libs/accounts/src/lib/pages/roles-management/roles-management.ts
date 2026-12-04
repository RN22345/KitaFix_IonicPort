import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { RoleInfo } from '../../models/account.model';
import { AccountsService } from '../../services/accounts';

@Component({
  selector: 'app-roles-management',
  templateUrl: './roles-management.html',
  standalone: true,
  imports: [IonContent, IonIcon, RouterLink],
})
export class RolesManagementPage {
  private accountsService = inject(AccountsService);

  roles = this.accountsService.getRoles();

  // The counts come from the accounts, which are not loaded yet when this page is opened first
  ionViewWillEnter() {
    void this.accountsService.loadAccounts();
  }

  // "1 account" or "2 accounts"
  accountCountText(role: RoleInfo): string {
    if (this.accountsService.loading) return 'Counting…';
    if (this.accountsService.error) return 'Count unavailable';
    const count = this.accountsService.countByRole(role.key);
    return count + (count === 1 ? ' account' : ' accounts');
  }
}
