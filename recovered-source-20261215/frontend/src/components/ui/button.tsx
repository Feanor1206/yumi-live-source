import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

const buttonStyle = cva('button', {
  variants: { variant: { primary: 'button-primary', secondary: 'button-secondary', plain: 'button-plain', danger: 'button-danger' } },
  defaultVariants: { variant: 'primary' },
});

export function Button({ asChild, className, variant, ...props }: ComponentProps<'button'> & VariantProps<typeof buttonStyle> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button';
  return <Component className={buttonStyle({ variant, className })} {...props} />;
}
