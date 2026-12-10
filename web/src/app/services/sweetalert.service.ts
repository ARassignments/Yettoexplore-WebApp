import { Injectable } from '@angular/core';

export type SwalIcon = 'success' | 'error' | 'warning' | 'info' | 'question';

@Injectable({
  providedIn: 'root',
})
export class SweetAlertService {
  private get swal(): any {
    return (window as any)?.Swal;
  }

  private getToastMixin(): any {
    const Swal = this.swal;
    if (!Swal?.mixin) return null;

    return Swal.mixin({
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 3000,
      timerProgressBar: true,
      didOpen: (toast: HTMLElement) => {
        toast.onmouseenter = Swal.stopTimer;
        toast.onmouseleave = Swal.resumeTimer;
      },
    });
  }

  success(message: string): void {
    this.fire('success', message);
  }

  error(message: string): void {
    this.fire('error', message);
  }

  warning(message: string): void {
    this.fire('warning', message);
  }

  info(message: string): void {
    this.fire('info', message);
  }

  fire(icon: SwalIcon, title: string): void {
    const Toast = this.getToastMixin();
    if (Toast) {
      Toast.fire({
        icon,
        title,
      });
    } else {
      alert(title);
    }
  }

  async confirmDelete(
    text: string,
    title = 'Are you sure?',
    options?: { html?: string; confirmButtonText?: string }
  ): Promise<boolean> {
    const Swal = this.swal;
    if (Swal?.fire) {
      const result = await Swal.fire({
        icon: 'warning',
        title,
        text: options?.html ? undefined : text,
        html: options?.html,
        width: 400,
        padding: '1.25rem',
        showCancelButton: true,
        confirmButtonText: options?.confirmButtonText || 'Yes, Delete',
        cancelButtonText: 'Cancel',
        confirmButtonColor: '#dc2626',
        cancelButtonColor: '#6b7280',
        reverseButtons: true,
        focusCancel: true,
      });
      return !!result.isConfirmed;
    }
    return confirm(text);
  }
}
