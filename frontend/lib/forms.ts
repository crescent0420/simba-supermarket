import type { FormEvent } from 'react';

/**
 * Turns a submit event into FormData for our own handler.
 *
 * Why not React 19's `<form action={fn}>`? React clears every field when such an action
 * finishes, even if the server said "invalid": the person would lose what they typed.
 * A plain onSubmit keeps the fields, so they can fix the one that is wrong.
 */
export function onFormSubmit(handler: (form: FormData) => void | Promise<void>) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handler(new FormData(event.currentTarget));
  };
}
