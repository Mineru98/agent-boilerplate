import { Card } from '@repo/ui';
import { useState } from 'react';
import { useSession } from '@/entities/session';
import { CredentialsLoginForm, QuickAccountGrid } from '@/features/auth-login';
import { BrandMark } from '@/shared/ui';
import './login-page.css';

export function LoginPage() {
  const { presets, loginWithPreset, loginWithCredentials } = useSession();
  const [loginError, setLoginError] = useState('');

  const handleCredentialsSubmit = async (email: string, password: string) => {
    setLoginError('');
    try {
      await loginWithCredentials(email, password);
    } catch {
      setLoginError('이메일 또는 비밀번호를 다시 확인해 주세요.');
    }
  };

  return (
    <section className="auth-screen">
      <div className="auth-container">
        <div className="auth-brand">
          <BrandMark size="md" />
          <div>
            <div className="auth-brand__name">FlowERP</div>
            <div className="tds-caption">멀티 워크스페이스 재고·주문 관리</div>
          </div>
        </div>

        <Card className="auth-card">
          <h1 className="tds-title" style={{ fontSize: 21 }}>
            워크스페이스 로그인
          </h1>
          <p className="tds-body" style={{ marginTop: 6 }}>
            회사 계정 이메일과 비밀번호를 입력해 업무를 시작하세요.
          </p>

          <CredentialsLoginForm onSubmit={handleCredentialsSubmit} errorMessage={loginError} />

          <div className="auth-divider">
            <span>또는 발급된 계정으로 바로 시작</span>
          </div>

          <QuickAccountGrid
            presets={presets}
            onSelectPreset={(presetId) => void loginWithPreset(presetId)}
          />
        </Card>
      </div>
    </section>
  );
}
