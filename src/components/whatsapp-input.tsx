'use client';

import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { maskBrPhone, normalizeBrWhatsapp, WHATSAPP_EXAMPLE } from '@/lib/whatsapp';

type Props = Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  value: string;
  onValueChange: (value: string) => void;
  mode?: 'whatsapp' | 'email' | 'mixed';
};

export function WhatsappInput({ value, onValueChange, mode = 'whatsapp', ...props }: Props) {
  const phone = mode === 'whatsapp';
  return (
    <Input
      type={phone ? 'tel' : mode === 'email' ? 'email' : 'text'}
      inputMode={phone ? 'tel' : 'email'}
      placeholder={phone ? WHATSAPP_EXAMPLE : 'seu@email.com'}
      {...props}
      value={value}
      onChange={({ currentTarget: input }) => {
        const raw = input.value;
        if (mode === 'email') return onValueChange(raw);
        // No contato misto, preserve e-mails, inclusive os que começam com números.
        if (mode === 'mixed') {
          const digits = raw.replace(/\D/g, '');
          const editing = value.startsWith('(');
          if (editing && raw.startsWith(value) && (/\D/.test(raw.slice(value.length)) || digits.length > 11)) {
            return onValueChange(value.replace(/\D/g, '') + raw.slice(value.length));
          }
          if (!/^[+()\d\s-]*$/.test(raw)) return onValueChange(raw);
          if (!editing && (!normalizeBrWhatsapp(raw) || (raw.startsWith('+55') && digits.length < 12))) {
            return onValueChange(raw);
          }
        }
        const masked = maskBrPhone(raw);
        // Mantenha o cursor junto ao dígito editado ao corrigir o DDD ou o número.
        const tail = raw.slice(input.selectionStart ?? raw.length).replace(/\D/g, '').length;
        let caret = masked.length;
        for (let remaining = tail; remaining && caret > 0;) {
          if (/\d/.test(masked[--caret])) remaining--;
        }
        if (masked === value && raw.length < value.length) {
          // Ao apagar um separador, passe por ele sem prender o cursor.
          caret = input.selectionStart ?? caret;
        }
        input.value = masked;
        input.setSelectionRange(caret, caret);
        onValueChange(masked);
      }}
    />
  );
}
