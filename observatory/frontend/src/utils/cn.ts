import { clsx, type ClassValue } from 'clsx';

/** Joins class names, skipping false/null values: cn('a', isOn && 'b'). */
export const cn = (...inputs: ClassValue[]): string => clsx(inputs);
