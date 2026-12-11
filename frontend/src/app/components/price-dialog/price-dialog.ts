/* src/app/components/price-dialog/price-dialog.ts */
import { Component, Inject, OnInit, ChangeDetectionStrategy, signal } from '@angular/core';

import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon'; // <--- 1. IMPORTANTE: Agregado
import { MatSelectModule } from '@angular/material/select';
import { Employee, EmployeeService } from '../../services/employee.service';

@Component({
  selector: 'app-price-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    FormsModule,
    MatIconModule,
    MatSelectModule
],
  templateUrl: './price-dialog.html',
  styleUrl: './price-dialog.scss'
})
export class PriceDialogComponent implements OnInit {
  precioFinal: number;
  employeeId = '';
  employees = signal<Employee[]>([]);
  loadingEmployees = signal(true);
  employeesError = signal('');

  constructor(
    public dialogRef: MatDialogRef<PriceDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { nombre: string, precioBase: number },
    private employeeService: EmployeeService
  ) {
    // Al abrir la ventana, mostramos el precio original sugerido
    this.precioFinal = data.precioBase;
  }

  ngOnInit(): void {
    this.employeeService.getEmployees().subscribe({
      next: (employees) => {
        this.employees.set((employees || []).filter((employee) => employee.active !== false));
        this.loadingEmployees.set(false);
      },
      error: () => {
        this.employeesError.set('No se pudieron cargar las profesionales.');
        this.loadingEmployees.set(false);
      }
    });
  }

  cancelar(): void {
    this.dialogRef.close();
  }

  confirmar(): void {
    const valor = Number(this.precioFinal);
    if (!Number.isFinite(valor) || valor < 0 || !this.employeeId) return;
    const employee = this.employees().find((option) => String(option.id) === String(this.employeeId));
    if (!employee) return;
    this.dialogRef.close({ precioFinal: valor, employeeId: String(employee.id), employeeName: employee.nombre });
  }
}
