import { Component, OnInit, computed, inject, signal , ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { MatDialogRef, MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatDividerModule } from '@angular/material/divider';

// SERVICIOS
import { ClientsService, Client } from '../../services/clients.service';
import { ANONYMOUS_CLIENT_ID, CartService, TipoPago } from '../../services/cart.service';
import { SettingsService } from '../../services/settings.service';

// COMPONENTES Y LIBRERÍAS
import { TicketDialogComponent, TicketData } from '../ticket-dialog/ticket-dialog';
@Component({
  selector: 'app-cart-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatListModule,
    MatInputModule,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatDividerModule
  ],
  templateUrl: './cart-detail.html',
  styleUrl: './cart-detail.scss'
})
export class CartDetailComponent implements OnInit {
  public cartService = inject(CartService);
  private clientsService = inject(ClientsService);
  private settingsService = inject(SettingsService);
  private dialog = inject(MatDialog);

  // SEÑALES
  clients = signal<Client[]>([]);
  searchText = signal('');
  selectedClientId = signal<string>('anon');

  // 💰 VARIABLES DE PAGO
  selectedPayment: TipoPago = 'EFECTIVO'; 
  abonoAmount: number = 0; 
  isCharging = signal(false);
  actionNotice = signal<{ icon: 'error' | 'warning' | 'info'; title: string; text?: string } | null>(null);
  private actionNoticeTimer?: number;
  private saleOperationId = crypto.randomUUID();

  // COMPUTADAS
  subtotal = computed(() => this.cartService.total());
  taxRate = computed(() => this.settingsService.settings().taxRate ?? 0);
  taxAmount = computed(() => this.subtotal() * this.taxRate());
  grandTotal = computed(() => this.subtotal() + this.taxAmount());

  // FILTRO CLIENTES
  filteredClients = computed(() => {
    const term = this.searchText().toLowerCase().trim();
    if (!term) return this.clients();
    return this.clients().filter((c) =>
      (c.nombre || '').toLowerCase().includes(term) ||
      (c.cedula || '').toLowerCase().includes(term)
    );
  });

  clienteLabel = computed(() => {
    const id = this.selectedClientId();
    if (this.isFinalConsumer(id)) return 'Consumidor Final';
    const client = this.clients().find((c) => c.id === id);
    return client ? client.nombre : 'Cliente seleccionado';
  });
  isFinalConsumerSelected = computed(() => this.isFinalConsumer(this.selectedClientId()));

  constructor(public dialogRef: MatDialogRef<CartDetailComponent>) {}

  ngOnInit(): void {
    const clienteActual = this.cartService.cliente();
    const cid = clienteActual ? clienteActual.id : null;
    
    // Si es null o temp-id, asumimos Consumidor Final
    if (!cid || cid === 'temp-id') {
        this.selectedClientId.set(ANONYMOUS_CLIENT_ID);
    } else {
        this.selectedClientId.set(cid);
    }
    
    this.cargarClientes();
  }

  cargarClientes() {
    this.clientsService.getClients().subscribe({
      next: (data) => {
        this.clients.set(data || []);
        this.inicializarTextoBuscador();
      },
      error: (err) => console.error('Error cargando clientes', err)
    });
  }

  inicializarTextoBuscador() {
    const currentId = this.selectedClientId();
    if (this.isFinalConsumer(currentId)) {
      this.searchText.set('Consumidor Final');
    } else {
      const client = this.clients().find(c => c.id === currentId);
      if (client) this.searchText.set(client.nombre);
    }
  }

  onOptionSelected(event: any) {
    const selectedValue = event.option.value; 
    
    if (selectedValue === ANONYMOUS_CLIENT_ID || this.isFinalConsumer(selectedValue?.id)) {
      this.selectedClientId.set(ANONYMOUS_CLIENT_ID);
      this.cartService.setCliente(null);
      this.searchText.set('Consumidor Final');
      
      // ⚠️ Si cambiamos a Consumidor Final y estaba en CRÉDITO, lo pasamos a EFECTIVO
      if (this.selectedPayment === 'CREDITO') {
        this.selectedPayment = 'EFECTIVO';
      }

    } else {
      this.selectedClientId.set(selectedValue.id);
      this.cartService.setCliente(selectedValue);
      this.searchText.set(selectedValue.nombre);
    }
  }

  limpiarBusqueda(event: Event) {
     this.searchText.set('');
  }

  // ==========================================
  // ⚡ LÓGICA DE COBRO ACTUALIZADA (CORREGIDA)
  // ==========================================

  setMetodo(metodo: TipoPago) {
    this.selectedPayment = metodo;
    if (metodo !== 'CREDITO') {
        this.abonoAmount = 0;
    }
  }

  cobrar() {
    if (this.isCharging()) return;
    // 0. Validar carrito vacío
    if (this.cartService.totalValue <= 0) { // Usamos el getter de compatibilidad
        this.showActionToast('warning', 'El carrito está vacío');
        return;
    }

    const serviceWithoutProfessional = this.cartService.items().find(
      (line) => line.item.tipo === 'SERVICIO' && !line.employee_id
    );
    if (serviceWithoutProfessional) {
      this.showActionToast(
        'warning',
        'Selecciona una profesional',
        `Indica quién realizó "${serviceWithoutProfessional.item.nombre}".`
      );
      return;
    }

    // 1. VALIDACIÓN VISUAL EXTRA
    if (this.selectedPayment === 'CREDITO' && this.isFinalConsumer(this.selectedClientId())) {
        this.showActionToast('warning', 'Selecciona una clienta', 'No se puede fiar a Consumidor Final.');
        return;
    }

    // 2. VALIDACIÓN DEL ABONO (Nueva)
    if (this.selectedPayment === 'CREDITO') {
        if (this.abonoAmount < 0) {
            this.showActionToast('warning', 'El abono no puede ser negativo');
            return;
        }
        if (this.abonoAmount > this.grandTotal()) {
            this.showActionToast('warning', 'El abono no puede superar el total');
            return;
        }
    }

    // 3. USAMOS LA NUEVA FUNCIÓN 'checkout' DEL SERVICIO
    // Pasamos los 4 argumentos: ID, Tipo, Tasa, Abono
    this.isCharging.set(true);
    this.cartService.checkout(
        this.selectedClientId(), 
        this.selectedPayment, 
        this.taxRate(),
        this.abonoAmount,
        this.saleOperationId
    ).subscribe({
      next: () => {
        
        // ÉXITO
        // 4. GENERAR TICKET
        this.generarTicket();
      },
      error: (err: any) => {
        this.isCharging.set(false);
        console.error('Error al cobrar:', err);
        if (err.message === 'NO_CREDIT_CF') {
            this.showActionToast('error', 'No se permite crédito a Consumidor Final');
        } else {
            this.showActionToast('error', 'No se pudo registrar la venta', err.error?.error);
        }
      }
    });
  }

  private showActionToast(
    icon: 'error' | 'warning' | 'info',
    title: string,
    text?: string
  ): void {
    if (this.actionNoticeTimer) window.clearTimeout(this.actionNoticeTimer);
    this.actionNotice.set({ icon, title, text });
    this.actionNoticeTimer = window.setTimeout(
      () => this.actionNotice.set(null),
      icon === 'error' ? 4600 : 3400
    );
  }

  noticeIcon(icon: 'error' | 'warning' | 'info'): string {
    return icon === 'error' ? 'error_outline' : icon === 'warning' ? 'warning_amber' : 'info_outline';
  }

  generarTicket() {
    const client = this.clients().find((c) => c.id === this.selectedClientId());
    const itemsSnapshot = [...this.cartService.items()];
    const finalTotal = this.grandTotal();
    const business = this.settingsService.settings();

    const ticketData: TicketData = {
      fecha: new Date(),
      cliente: client?.nombre || 'Consumidor Final',
      identificacion: client?.cedula || '9999999999',
      items: itemsSnapshot.map((i) => ({
        nombre: i.item.nombre,
        cantidad: i.cantidad,
        precio: i.precioVenta,
        subtotal: i.subtotal,
        profesional: i.employee_name || undefined
      })),
      total: Number(finalTotal) || 0,
      
      // 👇 CAMPOS NUEVOS (Cruciales para el recibo de crédito)
      tipoPago: this.selectedPayment,
      abono: this.abonoAmount,

      businessName: business.name,
      businessRuc: business.ruc,
      businessAddress: business.address,
      businessPhone: business.phone,
      taxRate: this.taxRate(),
      statusMessage: this.selectedPayment === 'CREDITO'
        ? 'Crédito registrado correctamente'
        : 'Venta registrada correctamente'
    };

    this.dialog.open(TicketDialogComponent, {
      data: ticketData,
      width: '340px',
      maxWidth: 'calc(100vw - 20px)',
      maxHeight: 'calc(100dvh - 20px)',
      panelClass: 'ticket-dialog-panel'
    });

    this.cartService.limpiarCarrito();
    this.cerrar();
  }

  cerrar() { this.dialogRef.close(); }

  private isFinalConsumer(id: string | null | undefined): boolean {
    if (!id || id === ANONYMOUS_CLIENT_ID || id === 'temp-id') return true;
    return this.clients().some((client) => client.id === id && client.cedula === '9999999999');
  }
  
  eliminar(index: number) {
    const items = this.cartService.items();
    items.splice(index, 1);
    this.cartService.items.set([...items]);
    if (items.length === 0) this.cerrar();
  }
}
