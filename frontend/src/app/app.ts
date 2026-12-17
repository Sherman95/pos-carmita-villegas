import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter, Subscription } from 'rxjs';


// Componentes
import { CartFooterComponent } from './components/cart-footer/cart-footer';
import { NavigationComponent } from './components/navigation/navigation';
import { SidenavComponent } from './components/sidenav/sidenav'; // <--- IMPORTAMOS EL NUEVO

import { MatSidenavModule, MatSidenav } from '@angular/material/sidenav';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    NavigationComponent,
    CartFooterComponent,
    SidenavComponent,
    MatSidenavModule
],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit, OnDestroy {
  @ViewChild('sidenav') sidenav!: MatSidenav;
  private updateSubscription?: Subscription;
  private readonly visibilityHandler = () => {
    if (document.visibilityState === 'visible') void this.checkForAppUpdate();
  };

  constructor(
    private authService: AuthService,
    private swUpdate: SwUpdate
  ) {}

  ngOnInit(): void {
    this.setupPwaUpdates();

    if (this.authService.getToken()) {
      this.authService.refreshCurrentUser().subscribe({
        error: () => {
          // El interceptor gestiona sesiones vencidas; ante un fallo de red
          // conservamos temporalmente la sesión local existente.
        }
      });
    }
  }

  ngOnDestroy(): void {
    this.updateSubscription?.unsubscribe();
    document.removeEventListener('visibilitychange', this.visibilityHandler);
  }

  get isAuthenticated(): boolean {
    return this.authService.currentUser() !== null;
  }

  get isLoginTransitionActive(): boolean {
    return this.authService.loginTransitionActive();
  }

  private setupPwaUpdates(): void {
    if (!this.swUpdate.isEnabled) return;

    this.updateSubscription = this.swUpdate.versionUpdates
      .pipe(filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'))
      .subscribe(() => window.location.reload());

    document.addEventListener('visibilitychange', this.visibilityHandler);
    void this.checkForAppUpdate();
  }

  private async checkForAppUpdate(): Promise<void> {
    if (!this.swUpdate.isEnabled) return;
    try {
      await this.swUpdate.checkForUpdate();
    } catch {
      // Sin conexión: la PWA conserva la versión funcional que ya tiene.
    }
  }
}
