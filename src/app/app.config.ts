import { Location } from '@angular/common';
import {
  ApplicationConfig,
  inject,
  provideZoneChangeDetection,
} from '@angular/core';

import {
  NavigationError,
  RouteReuseStrategy,
  Router,
  provideRouter,
  withComponentInputBinding,
  withNavigationErrorHandler,
} from '@angular/router';

import {
  IonicRouteStrategy,
  provideIonicAngular,
} from '@ionic/angular';

import {
  getSupabaseClient,
  provideBooking,
} from '@kitafix/booking';

import { ACCOUNTS_AUTH_CLIENT, NetworkService } from '@kitafix/accounts';
import { provideRepairOps } from '@kitafix/repair-ops';
import { environment } from '../environments/environment';
import { routes } from './app.routes';

/**
 * Every page is its own file, loaded when it is first opened. On the web that can
 * fail, and then a tap on a tab did nothing.
 */
function pageFileFailed(failure: NavigationError): void {
  // Chrome, Firefox and Safari each word it differently.
  if (!/dynamically imported module|importing a module script/i.test(String(failure.error))) return;
  if (!navigator.onLine) {
    void inject(NetworkService).goOffline();
    return;
  }
  // Online: a new version was deployed and the old files are gone, so load the new one.
  // Never on the first page of a visit, or a broken server would reload forever.
  if (inject(Router).navigated) {
    window.location.assign(inject(Location).prepareExternalUrl(failure.url));
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({
      eventCoalescing: true,
    }),

    {
      provide: RouteReuseStrategy,
      useClass: IonicRouteStrategy,
    },

    provideIonicAngular(),

    provideRouter(
      routes,
      withComponentInputBinding(),
      withNavigationErrorHandler(pageFileFailed)
    ),

    {
      provide: ACCOUNTS_AUTH_CLIENT,
      useFactory: () =>
        getSupabaseClient(
          environment.supabaseUrl,
          environment.supabaseAnonKey
        ),
    },

    provideBooking({
      useMockData: environment.useMockData,
      supabaseUrl: environment.supabaseUrl,
      supabaseAnonKey: environment.supabaseAnonKey,
      locations: environment.locations,
      branchPoints: environment.branchPoints,
      slotTimes: environment.slotTimes,
      currency: environment.currency,
    }),

    // Team 3. Its technician picker reuses provideBooking's TechniciansGateway.
    provideRepairOps({
      useMockData: environment.useMockData,
      supabaseUrl: environment.supabaseUrl,
      supabaseAnonKey: environment.supabaseAnonKey,
      currency: environment.currency,
    }),
  ],
};