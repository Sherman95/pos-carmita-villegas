import { Component, Inject, ChangeDetectionStrategy, ElementRef, OnDestroy, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';

interface TicketItem {
  nombre: string;
  cantidad: number;
  precio: number;
  subtotal: number;
  profesional?: string;
}

// 👇 AQUÍ ESTÁ LA SOLUCIÓN: Agregamos tipoPago y abono
export interface TicketData {
  fecha: Date;
  cliente: string;
  identificacion?: string;
  items: TicketItem[];
  total: number;
  
  // ✅ ESTOS SON LOS CAMPOS QUE FALTABAN
  tipoPago?: string;  
  abono?: number;     

  businessName?: string;
  businessRuc?: string;
  businessAddress?: string;
  businessPhone?: string;
  taxRate?: number; 
  statusMessage?: string;
}

@Component({
  selector: 'app-ticket-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule],
  templateUrl: './ticket-dialog.html',
  styleUrl: './ticket-dialog.scss'
})
export class TicketDialogComponent implements OnDestroy {
  @ViewChild('ticketPaper', { static: true }) ticketPaper!: ElementRef<HTMLElement>;
  statusVisible = signal(false);
  private statusTimer?: number;

  constructor(
    private dialogRef: MatDialogRef<TicketDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: TicketData
  ) {
    if (data.statusMessage) {
      this.statusVisible.set(true);
      this.statusTimer = window.setTimeout(() => this.statusVisible.set(false), 3200);
    }
  }

  ngOnDestroy(): void {
    if (this.statusTimer) window.clearTimeout(this.statusTimer);
  }

  imprimir() {
    const ticket = this.ticketPaper?.nativeElement;
    if (!ticket) return;

    // Se imprime una copia HTML efímera; no se crea ni almacena ningún PDF.
    const printFrame = document.createElement('iframe');
    printFrame.setAttribute('title', 'Impresión de comprobante');
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = '0';
    printFrame.style.opacity = '0';

    const cleanup = () => {
      if (printFrame.parentNode) printFrame.parentNode.removeChild(printFrame);
    };

    printFrame.onload = () => {
      const printWindow = printFrame.contentWindow;
      if (!printWindow) {
        cleanup();
        return;
      }
      printWindow.onafterprint = cleanup;
      window.setTimeout(() => {
        printWindow.focus();
        printWindow.print();
      }, 120);
    };

    document.body.appendChild(printFrame);
    const printDocument = printFrame.contentDocument;
    if (!printDocument) {
      cleanup();
      return;
    }

    printDocument.open();
    printDocument.write(`<!doctype html>
      <html lang="es">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Comprobante de venta</title>
          <style>${this.printStyles}</style>
        </head>
        <body>${ticket.outerHTML}</body>
      </html>`);
    printDocument.close();

    // Respaldo para navegadores que no disparan afterprint.
    window.setTimeout(cleanup, 60_000);
  }

  cerrar() {
    this.dialogRef.close();
  }

  get subtotal(): number {
    const rate = this.data.taxRate ?? 0.15; 
    const divisor = 1 + rate;
    return this.redondear(this.data.total / divisor);
  }

  get iva(): number {
    return this.redondear(this.data.total - this.subtotal);
  }

  private redondear(valor: number): number {
    return Math.round((Number(valor) || 0) * 100) / 100;
  }

  private get printStyles(): string {
    return `
      @page { size: 80mm auto; margin: 3mm; }
      * { box-sizing: border-box; }
      html, body { width: 74mm; margin: 0; padding: 0; background: #fff; color: #000; }
      body { font-family: "Courier New", monospace; font-size: 10.5px; line-height: 1.28; }
      .ticket-paper { width: 74mm; margin: 0; padding: 0; border: 0; background: #fff; color: #000; }
      .header, .footer { text-align: center; }
      .brand { margin-bottom: 2px; font-size: 12px; font-weight: 800; }
      .text { margin-top: 1px; }
      .separator { margin: 6px 0; border-bottom: 1px dashed #000; }
      .info .row, .totals .row { display: flex; justify-content: space-between; gap: 5px; margin: 2px 0; }
      .info .row span:first-child { flex: 0 0 auto; font-weight: 700; }
      .info .row span:last-child { min-width: 0; text-align: right; overflow-wrap: anywhere; }
      .table-head, .table-body { display: grid; grid-template-columns: 7mm minmax(0, 1fr) 15mm 16mm; gap: 1mm; align-items: start; }
      .table-head { padding-bottom: 3px; border-bottom: 1px solid #000; font-weight: 700; }
      .table-body { padding: 4px 0; border-bottom: 1px dotted #aaa; }
      .qty { text-align: center; }
      .price, .total { text-align: right; }
      .desc { min-width: 0; overflow-wrap: anywhere; }
      .item-name { display: block; font-weight: 700; }
      .item-professional { display: block; margin-top: 1px; font-size: 9px; font-weight: 400; }
      .totals .total { margin-top: 4px; padding-top: 4px; border-top: 1px solid #000; font-size: 12px; font-weight: 800; }
      .footer { margin-top: 7px; }
    `;
  }
}
