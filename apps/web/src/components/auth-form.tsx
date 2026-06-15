'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button } from './ui/button';
import { Card, CardBody, CardHeader } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128)
});

const registerSchema = loginSchema.extend({
  name: z.string().trim().min(2).max(120)
});

type AuthFormValues = {
  name?: string;
  email: string;
  password: string;
};

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const auth = useAuth();
  const [error, setError] = useState<string | null>(null);
  const schema = mode === 'register' ? registerSchema : loginSchema;
  const form = useForm<AuthFormValues>({
    resolver: zodResolver(schema),
    defaultValues: mode === 'register' ? { name: '', email: '', password: '' } : { email: '', password: '' }
  });

  async function onSubmit(values: AuthFormValues) {
    setError(null);
    try {
      if (mode === 'register') {
        await auth.register(values.name ?? '', values.email, values.password);
      } else {
        await auth.login(values.email, values.password);
      }
      router.replace('/dashboard');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Authentication failed.');
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader>
          <h1 className="text-xl font-semibold">{mode === 'login' ? 'Sign in' : 'Create account'}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === 'login' ? 'Open your groups and balances.' : 'Start tracking shared expenses.'}
          </p>
        </CardHeader>
        <CardBody>
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            {mode === 'register' && (
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" autoComplete="name" {...form.register('name')} />
                {form.formState.errors.name && <p className="text-sm text-danger">{form.formState.errors.name.message}</p>}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="email" {...form.register('email')} />
              {form.formState.errors.email && <p className="text-sm text-danger">{form.formState.errors.email.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} {...form.register('password')} />
              {form.formState.errors.password && <p className="text-sm text-danger">{form.formState.errors.password.message}</p>}
            </div>
            {error && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-danger">{error}</p>}
            <Button className="w-full" type="submit" disabled={form.formState.isSubmitting}>
              {mode === 'login' ? 'Sign in' : 'Create account'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            {mode === 'login' ? 'No account yet?' : 'Already registered?'}{' '}
            <Link className="font-medium text-primary" href={mode === 'login' ? '/register' : '/login'}>
              {mode === 'login' ? 'Create one' : 'Sign in'}
            </Link>
          </p>
        </CardBody>
      </Card>
    </main>
  );
}
