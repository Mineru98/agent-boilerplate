import type { DemoPreset, ItemDto, JwtClaims, OrderDto, Role } from '@repo/shared-types';
import {
  Badge,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  Input,
  ListRow,
  Toast,
  type ToastTone,
} from '@repo/ui';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { erpClient } from './api';
import { SpotlightTour, type SpotlightStep } from './SpotlightTour';

declare global {
  interface Window {
    __ERP_AUTH_TOKEN__?: string | null;
  }
}

const TOUR_STORAGE_KEY = 'flowerp_spotlight_done_v1';

const ROLE_LABELS: Record<Role, string> = {
  admin: '관리자',
  staff: '담당자',
  viewer: '열람자',
};

const SPOTLIGHT_STEPS: readonly SpotlightStep[] = [
  {
    selector: '#tour-account-menu',
    title: '회사 및 계정 전환',
    description:
      '현재 로그인한 회사와 권한을 확인합니다. 메뉴를 열어 다른 회사나 역할 계정으로 전환하면 화면과 AI 명령어가 즉시 바뀝니다.',
  },
  {
    selector: '#tour-kpi-strip',
    title: '실시간 재고·주문 요약',
    description:
      '현재 회사의 관리 품목 수, 총 보유 재고, 재고 부족 주의 품목, 주문 건수를 한눈에 파악할 수 있습니다.',
  },
  {
    selector: '#tour-items-card',
    title: '품목 관리와 안전한 삭제',
    description:
      '품목 검색, 주문 생성, 재고 수정을 바로 처리합니다. 데이터 삭제는 안전을 위해 화면의 삭제 버튼에서만 직접 실행할 수 있습니다.',
  },
  {
    selector: '#tour-orders-card',
    title: '주문 현황 실시간 반영',
    description:
      '화면이나 AI 어시스턴트를 통해 접수된 주문이 기록되며 품목 재고도 자동으로 차감됩니다.',
  },
  {
    selector: '#tds-agent-fab-host',
    title: 'AI 어시스턴트와 / 슬래시 명령',
    description:
      '우측 하단 AI 어시스턴트를 열고 / 를 입력하면 현재 계정의 권한으로 실행 가능한 업무 명령만 자동으로 추천됩니다.',
  },
];

function broadcastAuthToken(token: string | null): void {
  window.__ERP_AUTH_TOKEN__ = token;
  if (token) {
    window.sessionStorage.setItem('erp_jwt', token);
  } else {
    window.sessionStorage.removeItem('erp_jwt');
  }
  window.dispatchEvent(new CustomEvent('auth:changed', { detail: { token } }));
  window.postMessage({ type: 'auth:changed', token }, window.location.origin);
}

export function App() {
  const [presets, setPresets] = useState<DemoPreset[]>([]);
  const [activePreset, setActivePreset] = useState<DemoPreset | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [claims, setClaims] = useState<JwtClaims | null>(null);
  const [items, setItems] = useState<ItemDto[]>([]);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [loading, setLoading] = useState(false);

  const [emailInput, setEmailInput] = useState('admin@toss-store.kr');
  const [passwordInput, setPasswordInput] = useState('demo1234');
  const [loginError, setLoginError] = useState('');

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [itemSort, setItemSort] = useState<'default' | 'stock-asc' | 'price-desc'>('default');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderDto['status']>('all');
  const [tourOpen, setTourOpen] = useState(false);

  const [createItemOpen, setCreateItemOpen] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemStock, setNewItemStock] = useState('15');
  const [newItemPrice, setNewItemPrice] = useState('65000');

  const [editItem, setEditItem] = useState<ItemDto | null>(null);
  const [editStock, setEditStock] = useState('0');

  const [orderTarget, setOrderTarget] = useState<ItemDto | null>(null);
  const [orderQty, setOrderQty] = useState('1');

  const [deleteTarget, setDeleteTarget] = useState<
    { kind: 'item'; item: ItemDto } | { kind: 'order'; order: OrderDto } | null
  >(null);

  const [toast, setToast] = useState<{ open: boolean; message: string; tone: ToastTone }>({
    open: false,
    message: '',
    tone: 'info',
  });

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    setToast({ open: true, message, tone });
  }, []);

  useEffect(() => {
    if (!toast.open) return;
    const timer = window.setTimeout(() => setToast((prev) => ({ ...prev, open: false })), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadErpData = useCallback(
    async (activeToken: string) => {
      setLoading(true);
      try {
        const [nextItems, nextOrders] = await Promise.all([
          erpClient.listItems(activeToken),
          erpClient.listOrders(activeToken),
        ]);
        setItems(nextItems);
        setOrders(nextOrders);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '데이터를 불러오지 못했습니다.', 'danger');
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  const completeSignIn = useCallback(
    async (nextToken: string, nextClaims: JwtClaims, allPresets: DemoPreset[]) => {
      const matched =
        allPresets.find(
          (p) => p.tenant_id === nextClaims.tenant_id && p.role === nextClaims.role,
        ) ?? null;

      setToken(nextToken);
      setClaims(nextClaims);
      setActivePreset(matched);
      setDropdownOpen(false);
      setSearchQuery('');
      broadcastAuthToken(nextToken);

      if (matched) {
        showToast(
          `${matched.company} · ${matched.name}(${ROLE_LABELS[matched.role]})님으로 접속했습니다.`,
          'success',
        );
      }

      await loadErpData(nextToken);

      if (window.localStorage.getItem(TOUR_STORAGE_KEY) !== 'true') {
        window.setTimeout(() => setTourOpen(true), 280);
      }
    },
    [loadErpData, showToast],
  );

  const selectPreset = useCallback(
    async (presetId: string, listOverride?: DemoPreset[]) => {
      try {
        const res = await erpClient.loginPreset(presetId);
        await completeSignIn(res.token, res.claims, listOverride ?? presets);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '로그인에 실패했습니다.', 'danger');
      }
    },
    [completeSignIn, presets, showToast],
  );

  const handleLoginSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setLoginError('');
    try {
      const res = await erpClient.loginCredentials(emailInput, passwordInput);
      await completeSignIn(res.token, res.claims, presets);
    } catch {
      setLoginError('이메일 또는 비밀번호를 다시 확인해 주세요.');
    }
  };

  const handleLogout = () => {
    setTourOpen(false);
    setDropdownOpen(false);
    setToken(null);
    setClaims(null);
    setActivePreset(null);
    setItems([]);
    setOrders([]);
    broadcastAuthToken(null);
  };

  useEffect(() => {
    void (async () => {
      try {
        const list = await erpClient.listPresets();
        setPresets(list);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '인증 서버에 연결할 수 없습니다.', 'danger');
      }
    })();
  }, [showToast]);

  useEffect(() => {
    const onDataChanged = () => {
      if (token) {
        void loadErpData(token);
      }
    };
    window.addEventListener('erp:data-changed', onDataChanged);
    return () => window.removeEventListener('erp:data-changed', onDataChanged);
  }, [token, loadErpData]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onOutsideClick = (event: MouseEvent) => {
      const el = event.target as HTMLElement | null;
      if (!el?.closest('.account-menu-wrap')) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('click', onOutsideClick);
    return () => document.removeEventListener('click', onOutsideClick);
  }, [dropdownOpen]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = items;
    if (lowStockOnly) {
      list = list.filter((i) => i.stock <= 10);
    }
    if (q) {
      list = list.filter(
        (i) => i.name.toLowerCase().includes(q) || i.id.toLowerCase().includes(q),
      );
    }
    if (itemSort === 'stock-asc') {
      return [...list].sort((a, b) => a.stock - b.stock);
    }
    if (itemSort === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [items, searchQuery, lowStockOnly, itemSort]);

  const filteredOrders = useMemo(() => {
    if (orderStatusFilter === 'all') return orders;
    return orders.filter((o) => o.status === orderStatusFilter);
  }, [orders, orderStatusFilter]);

  const totalStock = useMemo(() => items.reduce((sum, i) => sum + i.stock, 0), [items]);
  const lowStockCount = useMemo(() => items.filter((i) => i.stock <= 10).length, [items]);
  const totalAsset = useMemo(() => items.reduce((sum, i) => sum + i.stock * i.price, 0), [items]);

  const canManageItems = claims?.role === 'admin';
  const canCreateOrder = claims?.role === 'admin' || claims?.role === 'staff';

  const handleCreateItem = async () => {
    if (!token) return;
    try {
      await erpClient.createItem(token, {
        name: newItemName,
        stock: Number(newItemStock),
        price: Number(newItemPrice),
      });
      setCreateItemOpen(false);
      setNewItemName('');
      showToast('새 품목을 등록했습니다.', 'success');
      await loadErpData(token);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '품목 등록에 실패했습니다.', 'danger');
    }
  };

  const handleUpdateStock = async () => {
    if (!token || !editItem) return;
    try {
      await erpClient.updateItemStock(token, editItem.id, { stock: Number(editStock) });
      setEditItem(null);
      showToast(`${editItem.name} 재고를 수정했습니다.`, 'success');
      await loadErpData(token);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '재고 수정에 실패했습니다.', 'danger');
    }
  };

  const handleQuickRestock = async (item: ItemDto, delta: number) => {
    if (!token) return;
    try {
      await erpClient.updateItemStock(token, item.id, { delta });
      showToast(`${item.name} 재고를 +${delta}개 입고했습니다.`, 'success');
      await loadErpData(token);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '입고 처리에 실패했습니다.', 'danger');
    }
  };

  const handleOrderStatus = async (order: OrderDto, status: OrderDto['status']) => {
    if (!token) return;
    try {
      await erpClient.updateOrderStatus(token, order.id, status);
      showToast(
        status === 'cancelled'
          ? `주문 ${order.id}를 취소하고 재고를 복구했습니다.`
          : `주문 ${order.id} 상태를 변경했습니다.`,
        status === 'cancelled' ? 'warning' : 'success',
      );
      await loadErpData(token);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '주문 상태 변경에 실패했습니다.', 'danger');
    }
  };

  const handleExportCsv = () => {
    const header = '품목코드,품목명,재고,단가';
    const rows = filteredItems.map(
      (i) => `${i.id},"${i.name.replaceAll('"', '""')}",${i.stock},${i.price}`,
    );
    const blob = new Blob([`\uFEFF${header}\n${rows.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventory-${claims?.tenant_id ?? 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('현재 재고 목록을 CSV로 내보냈습니다.', 'info');
  };

  const handleCreateOrder = async () => {
    if (!token || !orderTarget) return;
    try {
      await erpClient.createOrder(token, {
        item_id: orderTarget.id,
        qty: Number(orderQty),
      });
      setOrderTarget(null);
      setOrderQty('1');
      showToast(`${orderTarget.name} 주문을 접수했습니다.`, 'success');
      await loadErpData(token);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '주문 생성에 실패했습니다.', 'danger');
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !deleteTarget) return;
    try {
      if (deleteTarget.kind === 'item') {
        await erpClient.deleteItem(token, deleteTarget.item.id);
        showToast(`${deleteTarget.item.name} 품목을 삭제했습니다.`, 'warning');
      } else {
        await erpClient.deleteOrder(token, deleteTarget.order.id);
        showToast(`주문 ${deleteTarget.order.id}를 삭제했습니다.`, 'warning');
      }
      setDeleteTarget(null);
      await loadErpData(token);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '삭제에 실패했습니다.', 'danger');
    }
  };

  if (!token || !claims) {
    return (
      <section className="auth-screen">
        <div className="auth-container">
          <div className="auth-brand">
            <div className="brand-mark" aria-hidden="true">
              F
            </div>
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

            <form className="auth-form" onSubmit={(e) => void handleLoginSubmit(e)}>
              <Input
                id="login-email"
                label="이메일"
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                required
              />
              <Input
                id="login-password"
                label="비밀번호"
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                required
              />
              {loginError ? <p className="auth-error">{loginError}</p> : null}
              <Button type="submit" size="lg" fullWidth>
                로그인
              </Button>
            </form>

            <div className="auth-divider">
              <span>또는 발급된 계정으로 바로 시작</span>
            </div>

            <div className="auth-quick-accounts">
              {presets.map((preset) => {
                const tone =
                  preset.role === 'admin'
                    ? 'success'
                    : preset.role === 'staff'
                      ? 'blue'
                      : 'neutral';
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-preset-id={preset.id}
                    className="auth-quick-btn"
                    onClick={() => void selectPreset(preset.id)}
                  >
                    <div className="auth-quick-btn__top">
                      <span>{preset.name}</span>
                      <Badge tone={tone}>{ROLE_LABELS[preset.role]}</Badge>
                    </div>
                    <div className="auth-quick-btn__company">{preset.company}</div>
                    <div className="auth-quick-btn__email">{preset.email}</div>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>

        <Toast open={toast.open} message={toast.message} tone={toast.tone} />
      </section>
    );
  }

  const companyName = activePreset?.company ?? claims.tenant_id;
  const userName = activePreset?.name ?? claims.sub;
  const userTitle = activePreset?.title ?? ROLE_LABELS[claims.role];
  const roleTone =
    claims.role === 'admin' ? 'success' : claims.role === 'staff' ? 'blue' : 'neutral';

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar__inner">
          <div className="topbar__left">
            <div className="brand-lockup">
              <div className="brand-mark brand-mark--sm" aria-hidden="true">
                F
              </div>
              <span className="brand-lockup__name">FlowERP</span>
            </div>
            <span className="topbar__sep" aria-hidden="true" />
            <div className="workspace-pill">
              <span>{companyName}</span>
              <Badge tone={roleTone}>{ROLE_LABELS[claims.role]}</Badge>
            </div>
          </div>

          <div className="topbar__right">
            <Button size="sm" variant="ghost" onClick={() => setTourOpen(true)}>
              가이드 투어
            </Button>

            <div className="account-menu-wrap" id="tour-account-menu">
              <button
                type="button"
                className="account-trigger"
                aria-expanded={dropdownOpen}
                onClick={() => setDropdownOpen((prev) => !prev)}
              >
                <span className="account-avatar">{userName.slice(0, 1)}</span>
                <span className="account-meta">
                  <span className="account-meta__name">{userName}</span>
                  <span className="account-meta__role">
                    {ROLE_LABELS[claims.role]} · {userTitle}
                  </span>
                </span>
                <span className="account-caret" aria-hidden="true">
                  ▾
                </span>
              </button>

              {dropdownOpen ? (
                <div className="account-dropdown" role="menu">
                  <div className="account-dropdown__section">
                    <div className="account-dropdown__label">현재 계정</div>
                    <div className="account-dropdown__current">
                      <strong>{userName}</strong> ({userTitle})
                      <br />
                      <span className="tds-caption">
                        {activePreset?.email ?? claims.sub} · {companyName}
                      </span>
                    </div>
                  </div>
                  <div className="account-dropdown__divider" />
                  <div className="account-dropdown__section">
                    <div className="account-dropdown__label">다른 계정으로 전환</div>
                    <div className="account-switch-list">
                      {presets.map((preset) => {
                        const active = preset.id === activePreset?.id;
                        const tone =
                          preset.role === 'admin'
                            ? 'success'
                            : preset.role === 'staff'
                              ? 'blue'
                              : 'neutral';
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            data-preset-id={preset.id}
                            className={`account-switch-item ${active ? 'is-active' : ''}`}
                            onClick={() => void selectPreset(preset.id)}
                          >
                            <div>
                              <div className="account-switch-item__name">
                                {preset.name} · {preset.company}
                              </div>
                              <div className="account-switch-item__sub">{preset.email}</div>
                            </div>
                            <Badge tone={tone}>{ROLE_LABELS[preset.role]}</Badge>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="account-dropdown__divider" />
                  <button type="button" className="account-logout-btn" onClick={handleLogout}>
                    로그아웃
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <main className="main-content">
        <div className="page-head">
          <div>
            <h1 className="tds-title">{companyName} 재고·주문 현황</h1>
            <p className="tds-body" style={{ marginTop: 4 }}>
              {userName} {userTitle}님 ({ROLE_LABELS[claims.role]}) 권한으로 접속 중입니다.
            </p>
          </div>
          <div className="page-head__actions">
            <Button size="sm" variant="ghost" onClick={handleExportCsv}>
              CSV 내보내기
            </Button>
            {canManageItems ? (
              <Button size="md" onClick={() => setCreateItemOpen(true)}>
                + 새 품목 등록
              </Button>
            ) : null}
          </div>
        </div>

        <section className="kpi-grid" id="tour-kpi-strip" aria-label="핵심 지표 요약">
          <div className="kpi-card">
            <span className="kpi-card__label">관리 품목</span>
            <span className="kpi-card__value">{items.length}종</span>
            <span className="kpi-card__sub">{companyName} 전용</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-card__label">총 보유 재고</span>
            <span className="kpi-card__value">{totalStock.toLocaleString('ko-KR')}개</span>
            <span className="kpi-card__sub">
              자산 약 {Math.round(totalAsset / 10000).toLocaleString('ko-KR')}만원
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-card__label">재고 부족 주의</span>
            <span className={`kpi-card__value ${lowStockCount > 0 ? 'kpi-card__value--warn' : ''}`}>
              {lowStockCount}건
            </span>
            <span className="kpi-card__sub">재고 10개 이하 품목</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-card__label">진행 중인 주문</span>
            <span className="kpi-card__value">{orders.length}건</span>
            <span className="kpi-card__sub">실시간 재고 연동</span>
          </div>
        </section>

        <div className="erp-grid">
          <Card id="tour-items-card">
            <div className="card-head">
              <div>
                <h2 className="tds-subtitle">품목 및 재고</h2>
                <p className="tds-caption" style={{ marginTop: 2 }}>
                  총 {filteredItems.length}개 품목
                </p>
              </div>
              <input
                type="search"
                className="tds-input tds-input--sm"
                value={searchQuery}
                placeholder="품목명 또는 코드 검색"
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="filter-bar">
              <div className="filter-pills">
                <button
                  type="button"
                  className={`filter-pill ${!lowStockOnly ? 'is-active' : ''}`}
                  onClick={() => setLowStockOnly(false)}
                >
                  전체 품목
                </button>
                <button
                  type="button"
                  className={`filter-pill ${lowStockOnly ? 'is-active' : ''}`}
                  onClick={() => setLowStockOnly(true)}
                >
                  재고 부족 ({lowStockCount})
                </button>
              </div>
              <select
                className="tds-select"
                aria-label="품목 정렬"
                value={itemSort}
                onChange={(e) =>
                  setItemSort(e.target.value as 'default' | 'stock-asc' | 'price-desc')
                }
              >
                <option value="default">기본순</option>
                <option value="stock-asc">재고 적은순</option>
                <option value="price-desc">단가 높은순</option>
              </select>
            </div>

            {!canManageItems ? (
              <div className="role-banner">
                {claims.role === 'viewer'
                  ? '현재 열람자 권한입니다. 품목과 주문 현황을 조회할 수 있으며 변경이 필요하면 관리자에게 요청하세요.'
                  : '현재 담당자 권한입니다. 품목 조회와 주문 생성을 처리할 수 있으며 품목 등록·재고 수정·삭제는 관리자 권한이 필요합니다.'}
              </div>
            ) : null}

            {loading ? (
              <EmptyState
                icon="..."
                title="품목을 불러오고 있습니다"
                description="현재 회사의 최신 재고 데이터를 조회하고 있습니다."
              />
            ) : filteredItems.length === 0 ? (
              <EmptyState
                icon="0"
                title="표시할 품목이 없습니다"
                description={
                  searchQuery
                    ? '검색어와 일치하는 품목이 없습니다.'
                    : '새 품목을 등록해 재고 관리를 시작해 보세요.'
                }
              />
            ) : (
              <div>
                {filteredItems.map((item) => (
                  <ListRow
                    key={item.id}
                    title={
                      <span>
                        {item.name}{' '}
                        <span className="tds-caption" style={{ marginLeft: 4 }}>
                          {item.id}
                        </span>
                      </span>
                    }
                    subtitle={`${item.price.toLocaleString('ko-KR')}원 · 재고 ${item.stock}개`}
                    right={
                      <>
                        <Badge tone={item.stock > 10 ? 'success' : 'warning'}>
                          재고 {item.stock}
                        </Badge>
                        {canCreateOrder ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setOrderTarget(item);
                              setOrderQty('1');
                            }}
                          >
                            주문
                          </Button>
                        ) : null}
                        {canManageItems ? (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleQuickRestock(item, 10)}
                            >
                              +10 입고
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditItem(item);
                                setEditStock(String(item.stock));
                              }}
                            >
                              재고 수정
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => setDeleteTarget({ kind: 'item', item })}
                            >
                              삭제
                            </Button>
                          </>
                        ) : null}
                      </>
                    }
                  />
                ))}
              </div>
            )}
          </Card>

          <Card id="tour-orders-card">
            <div className="card-head">
              <div>
                <h2 className="tds-subtitle">최근 주문 내역</h2>
                <p className="tds-caption" style={{ marginTop: 2 }}>
                  주문 승인 시 품목 재고가 자동으로 차감됩니다
                </p>
              </div>
              <Badge tone="neutral">{orders.length}건</Badge>
            </div>

            <div className="filter-bar">
              <div className="filter-pills">
                {(
                  [
                    ['all', '전체'],
                    ['confirmed', '확정'],
                    ['pending', '대기'],
                    ['cancelled', '취소'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`filter-pill ${orderStatusFilter === key ? 'is-active' : ''}`}
                    onClick={() => setOrderStatusFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <EmptyState
                icon="0"
                title="표시할 주문이 없습니다"
                description="품목 목록의 주문 버튼이나 우측 하단 AI 어시스턴트로 새 주문을 생성해 보세요."
              />
            ) : (
              <div>
                {filteredOrders.map((order) => (
                  <ListRow
                    key={order.id}
                    title={`${order.item_name ?? order.item_id} × ${order.qty}개`}
                    subtitle={`${order.id} · 담당 ${order.created_by}`}
                    right={
                      <>
                        <Badge
                          tone={
                            order.status === 'cancelled'
                              ? 'neutral'
                              : order.status === 'pending'
                                ? 'warning'
                                : 'blue'
                          }
                        >
                          {order.status === 'confirmed'
                            ? '확정'
                            : order.status === 'pending'
                              ? '대기'
                              : '취소'}
                        </Badge>
                        {canCreateOrder && order.status !== 'cancelled' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleOrderStatus(order, 'cancelled')}
                          >
                            주문 취소
                          </Button>
                        ) : null}
                        {canManageItems ? (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => setDeleteTarget({ kind: 'order', order })}
                          >
                            삭제
                          </Button>
                        ) : null}
                      </>
                    }
                  />
                ))}
              </div>
            )}
          </Card>
        </div>
      </main>

      <BottomSheet
        open={createItemOpen}
        title="새 품목 등록"
        description={`${companyName} 재고 목록에 품목을 추가합니다.`}
        onClose={() => setCreateItemOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateItemOpen(false)}>
              취소
            </Button>
            <Button onClick={() => void handleCreateItem()} disabled={!newItemName.trim()}>
              품목 등록
            </Button>
          </>
        }
      >
        <div className="erp-form-stack">
          <Input
            id="item-name"
            label="품목명"
            value={newItemName}
            placeholder="예: NFC 결제 리더기"
            onChange={(e) => setNewItemName(e.target.value)}
          />
          <Input
            id="item-stock"
            label="초기 재고"
            type="number"
            min={0}
            value={newItemStock}
            onChange={(e) => setNewItemStock(e.target.value)}
          />
          <Input
            id="item-price"
            label="단가 (원)"
            type="number"
            min={0}
            value={newItemPrice}
            onChange={(e) => setNewItemPrice(e.target.value)}
          />
        </div>
      </BottomSheet>

      <BottomSheet
        open={Boolean(editItem)}
        title="재고 수량 수정"
        description={editItem ? `${editItem.name} (${editItem.id})` : undefined}
        onClose={() => setEditItem(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditItem(null)}>
              취소
            </Button>
            <Button onClick={() => void handleUpdateStock()}>저장하기</Button>
          </>
        }
      >
        <Input
          id="edit-stock"
          label="변경할 재고 수량"
          type="number"
          min={0}
          value={editStock}
          onChange={(e) => setEditStock(e.target.value)}
        />
      </BottomSheet>

      <BottomSheet
        open={Boolean(orderTarget)}
        title="새 주문 접수"
        description={
          orderTarget ? `${orderTarget.name} · 현재 재고 ${orderTarget.stock}개` : undefined
        }
        onClose={() => setOrderTarget(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOrderTarget(null)}>
              취소
            </Button>
            <Button onClick={() => void handleCreateOrder()}>주문 확정</Button>
          </>
        }
      >
        <Input
          id="order-qty"
          label="주문 수량"
          type="number"
          min={1}
          max={orderTarget?.stock ?? 999}
          value={orderQty}
          onChange={(e) => setOrderQty(e.target.value)}
        />
      </BottomSheet>

      <BottomSheet
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'item' ? '품목을 삭제할까요?' : '주문 내역을 삭제할까요?'}
        description={
          deleteTarget?.kind === 'item'
            ? `${deleteTarget.item.name} (${deleteTarget.item.id})`
            : deleteTarget?.kind === 'order'
              ? `주문번호 ${deleteTarget.order.id}`
              : undefined
        }
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              취소
            </Button>
            <Button variant="danger" onClick={() => void handleConfirmDelete()}>
              삭제하기
            </Button>
          </>
        }
      >
        <p className="tds-body">삭제한 데이터는 복구할 수 없습니다. 계속 진행하시겠습니까?</p>
      </BottomSheet>

      <SpotlightTour
        open={tourOpen}
        steps={SPOTLIGHT_STEPS}
        onFinish={(skipped) => {
          setTourOpen(false);
          window.localStorage.setItem(TOUR_STORAGE_KEY, 'true');
          showToast(
            skipped
              ? '가이드를 건너뛰었습니다. 상단 가이드 투어 버튼으로 언제든 다시 볼 수 있습니다.'
              : '가이드를 완료했습니다. 바로 업무를 시작해 보세요.',
            skipped ? 'info' : 'success',
          );
        }}
      />

      <Toast open={toast.open} message={toast.message} tone={toast.tone} />
    </div>
  );
}
