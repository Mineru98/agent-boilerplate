import { Button, Input } from '@repo/ui';
import { type FormEvent, useState } from 'react';

export interface CredentialsLoginFormProps {
  onSubmit: (email: string, password: string) => Promise<void>;
  errorMessage: string;
}

export function CredentialsLoginForm({ onSubmit, errorMessage }: CredentialsLoginFormProps) {
  const [email, setEmail] = useState('admin@toss-store.kr');
  const [password, setPassword] = useState('demo1234');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void onSubmit(email, password);
  };

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <Input
        id="login-email"
        label="이메일"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <Input
        id="login-password"
        label="비밀번호"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      {errorMessage ? <p className="auth-error">{errorMessage}</p> : null}
      <Button type="submit" size="lg" fullWidth>
        로그인
      </Button>
    </form>
  );
}
