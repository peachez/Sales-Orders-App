import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CUSTOMER_FIELDS, ORDER_FIELDS } from './fields.js';
import * as api from './api.js';

const OTHER = '__other__';

/* ------------------------------ routing ------------------------------ */
// Hash routes (#/orders, #/customers/<id>, ...) so the browser back button works
// and GitHub Pages needs no server config.

const parseRoute = (hash) => {
  const [a, b, c] = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map(decodeURIComponent);
  if (a === 'customers') {
    if (b === 'new') return { tab: 'customers', sub: { type: 'newCustomer' } };
    if (b && c === 'edit') return { tab: 'customers', sub: { type: 'editCustomer', id: b } };
    if (b && c === 'order') return { tab: 'customers', sub: { type: 'order', customerId: b } };
    if (b) return { tab: 'customers', sub: { type: 'customer', id: b } };
    return { tab: 'customers', sub: null };
  }
  if (a === 'orders' && b) return { tab: 'orders', sub: { type: 'order', id: b } };
  if (a === 'new') return { tab: 'new', sub: null };
  if (a === 'settings') return { tab: 'settings', sub: null };
  return { tab: 'orders', sub: null };
};

const pathFor = (s) => {
  switch (s.type) {
    case 'customer':
      return `/customers/${encodeURIComponent(s.id)}`;
    case 'editCustomer':
      return `/customers/${encodeURIComponent(s.id)}/edit`;
    case 'newCustomer':
      return '/customers/new';
    default: // order
      return s.id
        ? `/orders/${encodeURIComponent(s.id)}`
        : `/customers/${encodeURIComponent(s.customerId)}/order`;
  }
};

let navigated = false; // true once the user has moved within the app, so history.back() stays inside it

const navigate = (path, { replace = false } = {}) => {
  if (replace) {
    window.location.replace(`#${path}`);
  } else {
    navigated = true;
    window.location.hash = path;
  }
};

const goBack = (fallback) => (navigated ? window.history.back() : navigate(fallback, { replace: true }));

function useRoute() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return parseRoute(hash);
}

/* ----------------------------- helpers ----------------------------- */

const todayStr = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const fullName = (c) =>
  c ? [c.firstName, c.lastName].filter(Boolean).join(' ') || '(no name)' : '(deleted customer)';

const money = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n.toLocaleString(undefined, { style: 'currency', currency: 'USD' }) : '';
};

const fmtDate = (v) => {
  if (!v) return '';
  const s = String(v);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : new Date(s);
  return isNaN(d) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const orderSortKey = (o) => `${String(o.orderDate || o.createdAt || '').slice(0, 10)}|${o.createdAt || ''}`;
const byNewest = (a, b) => orderSortKey(b).localeCompare(orderSortKey(a));

// Choices for a dropdown: the Options tab if it has any, otherwise the starting list from fields.js.
const optionsFor = (options, f) => {
  const fromSheet = options?.[f.key] ?? (f.optionsKey ? options?.[f.optionsKey] : undefined);
  return uniqueCI(fromSheet && fromSheet.length ? fromSheet : f.options || []);
};

const uniqueCI = (list) => {
  const seen = new Set();
  return list.filter((v) => {
    const k = String(v).trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

const initialValues = (fields, existing) =>
  Object.fromEntries(
    fields.map((f) => {
      let v = existing ? existing[f.key] ?? '' : f.default === 'today' ? todayStr() : '';
      v = String(v ?? '');
      if (f.type === 'date') v = v.slice(0, 10);
      return [f.key, v];
    })
  );

const prepare = (fields, form) =>
  Object.fromEntries(
    fields.map((f) => {
      let v = String(form[f.key] ?? '').trim();
      if ((f.type === 'money' || f.type === 'number') && v !== '') v = Number(v);
      return [f.key, v];
    })
  );

/* ------------------------------- app ------------------------------- */

export default function App() {
  const [config, setConfig] = useState(api.getConfig());
  const { tab, sub } = useRoute();
  const [loaded, setLoaded] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [options, setOptions] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const configured = Boolean(config.url && config.token);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2400);
  };

  const refresh = useCallback(async () => {
    if (!configured) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.listAll();
      setCustomers(data.customers);
      setOrders(data.orders);
      setOptions(data.options);
      // First run: copy the starting dropdown values from fields.js into the Options tab.
      const missing = {};
      [...CUSTOMER_FIELDS, ...ORDER_FIELDS]
        .filter((f) => f.type === 'select')
        .forEach((f) => {
          if (!(data.options[f.key] || []).length) missing[f.key] = f.options || [];
        });
      if (Object.keys(missing).length) {
        try {
          setOptions(await api.seedOptions(missing));
        } catch {
          /* not fatal: dropdowns fall back to the starting list */
        }
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [configured]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const customerById = useMemo(() => new Map(customers.map((c) => [String(c.id), c])), [customers]);

  const statsByCustomer = useMemo(() => {
    const m = new Map();
    orders.forEach((o) => {
      const k = String(o.customerId);
      const s = m.get(k) || { count: 0, total: 0, last: '' };
      s.count += 1;
      s.total += parseFloat(o.amountPaid) || 0;
      const d = String(o.orderDate || o.createdAt || '').slice(0, 10);
      if (d > s.last) s.last = d;
      m.set(k, s);
    });
    return m;
  }, [orders]);

  const go = (next) => navigate(pathFor(next));
  const close = () => goBack(`/${tab}`);
  const switchTab = (t) => navigate(`/${t}`);

  /* ---- mutations ---- */

  // Any dropdown value that isn't in the Options tab yet gets added there.
  const ensureOptions = async (fields, values) => {
    for (const f of fields.filter((x) => x.type === 'select')) {
      const v = String(values[f.key] ?? '').trim();
      if (!v) continue;
      if (optionsFor(options, f).some((o) => o.toLowerCase() === v.toLowerCase())) continue;
      const next = await api.addOption(f.key, v);
      setOptions((o) => ({ ...o, [f.key]: next }));
    }
  };

  const saveCustomer = async (form, existing) => {
    await ensureOptions(CUSTOMER_FIELDS, form);
    if (existing) {
      const saved = await api.updateRecord('Customers', { ...form, id: existing.id });
      setCustomers((cs) => cs.map((c) => (c.id === saved.id ? saved : c)));
      showToast('Customer updated');
      return saved;
    }
    const saved = await api.addRecord('Customers', form);
    setCustomers((cs) => [...cs, saved]);
    showToast('Customer added');
    return saved;
  };

  const removeCustomer = async (customer) => {
    await api.deleteRecord('Customers', customer.id);
    setCustomers((cs) => cs.filter((c) => c.id !== customer.id));
    showToast('Customer deleted');
  };

  // payload: { customerId, customerDraft, order }
  const saveOrder = async ({ customerId, customerDraft, order }, existing) => {
    let cid = customerId;
    let created = null;
    await ensureOptions(ORDER_FIELDS, order);
    if (customerDraft) {
      await ensureOptions(CUSTOMER_FIELDS, customerDraft);
      created = await api.addRecord('Customers', customerDraft);
      setCustomers((cs) => [...cs, created]);
      cid = created.id;
    }
    try {
      if (existing) {
        const saved = await api.updateRecord('Orders', { ...order, customerId: cid, id: existing.id });
        setOrders((os) => os.map((o) => (o.id === saved.id ? saved : o)));
        showToast('Order updated');
      } else {
        const saved = await api.addRecord('Orders', { ...order, customerId: cid });
        setOrders((os) => [...os, saved]);
        showToast('Order saved to sheet');
      }
    } catch (e) {
      // The new customer was already saved; let the form reuse it on retry.
      if (created) e.createdCustomerId = created.id;
      throw e;
    }
  };

  const removeOrder = async (order) => {
    await api.deleteRecord('Orders', order.id);
    setOrders((os) => os.filter((o) => o.id !== order.id));
    showToast('Order deleted');
  };

  /* ---- screens ---- */

  if (!configured || tab === 'settings') {
    return (
      <Shell tab="settings" onTab={switchTab} configured={configured} toast={toast}>
        <Settings
          config={config}
          onSave={(c) => {
            api.saveConfig(c);
            setConfig(api.getConfig());
            navigate('/orders');
          }}
          onClear={() => {
            api.clearConfig();
            setConfig(api.getConfig());
            setCustomers([]);
            setOrders([]);
          }}
        />
      </Shell>
    );
  }

  let body = null;

    const notFound =
    ((sub?.type === 'customer' || sub?.type === 'editCustomer') && !customerById.has(String(sub.id))) ||
    (sub?.type === 'order' && sub.id && !orders.some((o) => o.id === sub.id)) ||
    (sub?.type === 'order' && !sub.id && !customerById.has(String(sub.customerId)));

  if (notFound) {
    body = loaded ? (
      <>
        <p className="muted center">Not found. It may have been deleted.</p>
        <button className="btn ghost" onClick={() => navigate(`/${tab}`, { replace: true })}>
          Back to list
        </button>
      </>
    ) : (
      <p className="muted center">Loading…</p>
    );
  } else if (sub?.type === 'customer') {
    const c = customerById.get(String(sub.id));
    body = c ? (
      <CustomerDetail
        customer={c}
        orders={orders.filter((o) => String(o.customerId) === String(c.id)).sort(byNewest)}
        onBack={close}
        onEdit={() => go({ type: 'editCustomer', id: c.id })}
        onNewOrder={() => go({ type: 'order', customerId: c.id })}
        onOpenOrder={(o) => go({ type: 'order', id: o.id })}
      />
    ) : (
      <p className="muted center">Customer not found.</p>
    );
  } else if (sub?.type === 'editCustomer' || sub?.type === 'newCustomer') {
    const c = sub.type === 'editCustomer' ? customerById.get(String(sub.id)) : null;
    const orderCount = c ? statsByCustomer.get(String(c.id))?.count || 0 : 0;
    console.log(options);
    body = (
      <CustomerForm
        key={sub.id || 'new'}
        existing={c}
        options={options}
        orderCount={orderCount}
        onSave={async (form) => {
          const saved = await saveCustomer(form, c);
          if (c) close();
          else navigate(`/customers/${encodeURIComponent(saved.id)}`, { replace: true });
        }}
        onCancel={close}
        onDelete={
          c && orderCount === 0
            ? async () => {
                await removeCustomer(c);
                navigate('/customers', { replace: true });
              }
            : null
        }
      />
    );
  } else if (sub?.type === 'order') {
    const existing = sub.id ? orders.find((o) => o.id === sub.id) : null;
    body = (
      <OrderForm
        key={sub.id || `new-${sub.customerId || ''}`}
        existing={existing}
        presetCustomerId={sub.customerId}
        customers={customers}
        options={options}
        onSave={async (payload) => {
          await saveOrder(payload, existing);
          close();
        }}
        onCancel={close}
        onDelete={
          existing
            ? async () => {
                await removeOrder(existing);
                goBack('/orders');
              }
            : null
        }
      />
    );
  } else if (tab === 'new') {
    body = (
      <OrderForm
        key="new"
        customers={customers}
        options={options}
        onSave={async (payload) => {
          await saveOrder(payload, null);
          switchTab('orders');
        }}
        onCancel={() => switchTab('orders')}
      />
    );
  } else if (tab === 'customers') {
    body = (
      <CustomerList
        customers={customers}
        stats={statsByCustomer}
        loading={loading}
        error={error}
        onRefresh={refresh}
        onOpen={(c) => go({ type: 'customer', id: c.id })}
        onAdd={() => go({ type: 'newCustomer' })}
      />
    );
  } else {
    body = (
      <OrderList
        orders={orders}
        customerById={customerById}
        loading={loading}
        error={error}
        onRefresh={refresh}
        onOpen={(o) => go({ type: 'order', id: o.id })}
      />
    );
  }

  return (
    <Shell tab={tab} onTab={switchTab} configured toast={toast}>
      {body}
    </Shell>
  );
}

/* ------------------------------ layout ------------------------------ */

function Shell({ tab, onTab, configured, toast, children }) {
  const items = [
    ['orders', '▤', 'Orders'],
    ['customers', '☺', 'Customers'],
    ['new', '＋', 'New order'],
    ['settings', '⚙', 'Settings'],
  ];
  return (
    <div className="app">
      <header className="topbar">
        <h1>Orders</h1>
        <span className="sub">Desert Firewood</span>
      </header>
      <main className="content">{children}</main>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      <nav className="tabbar">
        {items.map(([key, icon, label]) => (
          <button
            key={key}
            className={tab === key ? 'active' : ''}
            disabled={!configured && key !== 'settings'}
            onClick={() => onTab(key)}
          >
            <span aria-hidden>{icon}</span>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

/* ------------------------------ lists ------------------------------ */

function OrderCard({ order, name, onClick }) {
  const getDefaultName = () => {
    const typeSingPluralKey = Number(order.itemQty) === 1 ? 'defaultSingularName' : 'defaultPluralName';
    return ORDER_FIELDS
      .filter((f) => f.default === 'name')
      .sort((a, b) => (a.defaultOrder || 0) - (b.defaultOrder || 0))
      .map((f) => {
        if (f.key === 'itemUnit') {
          const option = f.options.find((o) => o.defaultSingularName === order[f.key] || o.defaultPluralName === order[f.key]);
          return option ? option[typeSingPluralKey] : order[f.key];
        }
        return order[f.key];
      })
      // add the word "of" between itemUnit and item, if both are present
      .filter(Boolean)
      .reduce((acc, curr, index, arr) => {
        console.log(arr);
        return `${acc} ${curr}${(index === 1 && arr.length > 2) ? ' of ' : ''}`;
      });
  };

  return (
    <button className="card" onClick={onClick}>
      <div className="card-top">
        <span className="name">{name || getDefaultName()}</span>
        <span className="amount">{money(order.amountPaid)}</span>
      </div>
      {name && <div className="card-mid">{getDefaultName()}</div>}
      <div className="card-bot">
        {order.paymentMethod && <span className="pill">{order.paymentMethod}</span>}
        {order.source && <span className="pill">{order.source}</span>}
        <span className="muted">{fmtDate(order.orderDate || order.createdAt)}</span>
      </div>
    </button>
  );
}

function Toolbar({ query, setQuery, placeholder, onRefresh, loading }) {
  return (
    <div className="toolbar">
      <input
        type="search"
        placeholder={placeholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <button className="btn ghost" onClick={onRefresh} disabled={loading} aria-label="Refresh">
        {loading ? '…' : '↻'}
      </button>
    </div>
  );
}

function OrderList({ orders, customerById, loading, error, onRefresh, onOpen }) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...orders].sort(byNewest);
    if (!q) return sorted;
    return sorted.filter((o) => {
      const hay = [fullName(customerById.get(String(o.customerId))), ...ORDER_FIELDS.map((f) => o[f.key])]
        .map((v) => String(v ?? '').toLowerCase())
        .join(' ');
      return hay.includes(q);
    });
  }, [orders, query, customerById]);

  const total = filtered.reduce((s, o) => s + (parseFloat(o.amountPaid) || 0), 0);

  return (
    <>
      <Toolbar query={query} setQuery={setQuery} placeholder="Search orders…" onRefresh={onRefresh} loading={loading} />
      {error && <div className="banner error">{error}</div>}
      <div className="summary">
        <span>
          {filtered.length} order{filtered.length === 1 ? '' : 's'}
        </span>
        <strong>{money(total) || '$0.00'}</strong>
      </div>
      {loading && orders.length === 0 && <p className="muted center">Loading…</p>}
      {!loading && !error && filtered.length === 0 && (
        <p className="muted center">{query ? 'No matches.' : 'No orders yet. Tap New order to add one.'}</p>
      )}
      <ul className="cards">
        {filtered.map((o) => (
          <li key={o.id}>
            <OrderCard
              order={o}
              name={fullName(customerById.get(String(o.customerId)))}
              onClick={() => onOpen(o)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}

function CustomerList({ customers, stats, loading, error, onRefresh, onOpen, onAdd }) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...customers].sort((a, b) => fullName(a).localeCompare(fullName(b)));
    if (!q) return sorted;
    return sorted.filter((c) =>
      CUSTOMER_FIELDS.map((f) => String(c[f.key] ?? '').toLowerCase())
        .join(' ')
        .includes(q)
    );
  }, [customers, query]);

  return (
    <>
      <Toolbar query={query} setQuery={setQuery} placeholder="Search customers…" onRefresh={onRefresh} loading={loading} />
      {error && <div className="banner error">{error}</div>}
      <div className="summary">
        <span>
          {filtered.length} customer{filtered.length === 1 ? '' : 's'}
        </span>
        <button className="btn small primary" onClick={onAdd}>
          ＋ Add customer
        </button>
      </div>
      {loading && customers.length === 0 && <p className="muted center">Loading…</p>}
      {!loading && !error && filtered.length === 0 && (
        <p className="muted center">{query ? 'No matches.' : 'No customers yet.'}</p>
      )}
      <ul className="cards">
        {filtered.map((c) => {
          const s = stats.get(String(c.id));
          return (
            <li key={c.id}>
              <button className="card" onClick={() => onOpen(c)}>
                <div className="card-top">
                  <span className="name">{fullName(c)}</span>
                  <span className="amount">{s ? money(s.total) : ''}</span>
                </div>
                {(c.phone || c.address) && (
                  <div className="card-mid muted">{[c.phone, c.address].filter(Boolean).join(' · ')}</div>
                )}
                <div className="card-bot muted">
                  {s ? `${s.count} order${s.count === 1 ? '' : 's'} · last ${fmtDate(s.last)}` : 'No orders yet'}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/* ---------------------------- customer pages ---------------------------- */

function CustomerDetail({ customer, orders, onBack, onEdit, onNewOrder, onOpenOrder }) {
  const total = orders.reduce((s, o) => s + (parseFloat(o.amountPaid) || 0), 0);
  return (
    <>
      <button className="btn link-plain back" onClick={onBack}>
        ‹ Back
      </button>
      <section className="panel">
        <h2>{fullName(customer)}</h2>
        {customer.phone && (
          <p>
            <a href={`tel:${customer.phone}`}>{String(customer.phone)}</a>
          </p>
        )}
        {customer.address && <p>{customer.address}</p>}
        {customer.notes && <p className="muted">{customer.notes}</p>}
        <div className="stats">
          <div>
            <strong>{orders.length}</strong>
            <span>orders</span>
          </div>
          <div>
            <strong>{money(total) || '$0.00'}</strong>
            <span>total paid</span>
          </div>
        </div>
        <div className="actions two">
          <button className="btn primary" onClick={onNewOrder}>
            ＋ New order
          </button>
          <button className="btn ghost" onClick={onEdit}>
            Edit customer
          </button>
        </div>
      </section>

      <h3 className="section-title">Order history</h3>
      {orders.length === 0 && <p className="muted center">No orders yet.</p>}
      <ul className="cards">
        {orders.map((o) => (
          <li key={o.id}>
            <OrderCard order={o} onClick={() => onOpenOrder(o)} />
          </li>
        ))}
      </ul>
    </>
  );
}

function CustomerForm({ existing, options, orderCount, onSave, onCancel, onDelete }) {
  const [form, setForm] = useState(() => initialValues(CUSTOMER_FIELDS, existing));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await onSave(prepare(CUSTOMER_FIELDS, form));
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await onDelete();
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={submit}>
      <h2>{existing ? 'Edit customer' : 'New customer'}</h2>
      <FieldList
        fields={CUSTOMER_FIELDS}
        values={form}
        options={options}
        onChange={(k, v) => setForm((s) => ({ ...s, [k]: v }))} />
      {err && <div className="banner error">{err}</div>}
      <div className="actions">
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? 'Saving…' : existing ? 'Save changes' : 'Save customer'}
        </button>
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
      {existing && (
        <div className="danger">
          {onDelete ? (
            !confirmDelete ? (
              <button type="button" className="btn link" onClick={() => setConfirmDelete(true)}>
                Delete this customer
              </button>
            ) : (
              <button type="button" className="btn danger-btn" onClick={remove} disabled={busy}>
                Tap again to permanently delete
              </button>
            )
          ) : (
            <p className="muted small">
              This customer has {orderCount} order{orderCount === 1 ? '' : 's'}. Delete or move them before
              deleting the customer.
            </p>
          )}
        </div>
      )}
    </form>
  );
}

/* ------------------------------ order form ------------------------------ */

function OrderForm({ existing, presetCustomerId, customers, options, onSave, onCancel, onDelete }) {
  const [customerId, setCustomerId] = useState(String(existing?.customerId ?? presetCustomerId ?? ''));
  const [mode, setMode] = useState(!existing && customers.length === 0 ? 'new' : 'pick');
  const [draft, setDraft] = useState(() => initialValues(CUSTOMER_FIELDS, null));
  const [form, setForm] = useState(() => initialValues(ORDER_FIELDS, existing));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selected = customers.find((c) => String(c.id) === customerId) || null;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (mode === 'pick' && !selected) {
      setErr('Choose a customer or add a new one.');
      return;
    }
    setBusy(true);
    try {
      await onSave({
        customerId: mode === 'pick' ? customerId : '',
        customerDraft: mode === 'new' ? prepare(CUSTOMER_FIELDS, draft) : null,
        order: prepare(ORDER_FIELDS, form),
      });
    } catch (e2) {
      if (e2.createdCustomerId) {
        setCustomerId(String(e2.createdCustomerId));
        setMode('pick');
      }
      setErr(e2.message);
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await onDelete();
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={submit}>
      <h2>{existing ? 'Edit order' : 'New order'}</h2>

      <div className="field">
        <span>
          Customer<em> *</em>
        </span>
        {selected ? (
          <div className="chip-row">
            <div>
              <strong>{fullName(selected)}</strong>
              <div className="muted small">{[selected.phone, selected.address].filter(Boolean).join(' · ')}</div>
            </div>
            <button type="button" className="btn link-plain" onClick={() => setCustomerId('')}>
              Change
            </button>
          </div>
        ) : mode === 'new' ? (
          <div className="panel">
            <p className="muted small">New customer</p>
            <FieldList
              fields={CUSTOMER_FIELDS}
              values={draft}
              options={options}
              onChange={(k, v) => setDraft((s) => ({ ...s, [k]: v }))} />
            {customers.length > 0 && (
              <button type="button" className="btn link-plain" onClick={() => setMode('pick')}>
                Pick an existing customer instead
              </button>
            )}
          </div>
        ) : (
          <CustomerPicker
            customers={customers}
            onPick={(c) => setCustomerId(String(c.id))}
            onNew={(q) => {
              const [first = '', ...rest] = q.trim().split(/\s+/).filter(Boolean);
              setDraft((s) => ({ ...s, firstName: first, lastName: rest.join(' ') }));
              setMode('new');
            }}
          />
        )}
      </div>

      <FieldList
        fields={ORDER_FIELDS}
        values={form}
        options={options}
        onChange={(k, v) => setForm((s) => ({ ...s, [k]: v }))} />

      {err && <div className="banner error">{err}</div>}

      <div className="actions">
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? 'Saving…' : existing ? 'Save changes' : 'Save order'}
        </button>
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>

      {existing && onDelete && (
        <div className="danger">
          {!confirmDelete ? (
            <button type="button" className="btn link" onClick={() => setConfirmDelete(true)}>
              Delete this order
            </button>
          ) : (
            <button type="button" className="btn danger-btn" onClick={remove} disabled={busy}>
              Tap again to permanently delete
            </button>
          )}
        </div>
      )}
    </form>
  );
}

function CustomerPicker({ customers, onPick, onNew }) {
  const [q, setQ] = useState('');

  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const sorted = [...customers].sort((a, b) => fullName(a).localeCompare(fullName(b)));
    const list = needle
      ? sorted.filter((c) =>
          [fullName(c), c.phone, c.address].map((v) => String(v ?? '').toLowerCase()).join(' ').includes(needle)
        )
      : sorted;
    return list.slice(0, 6);
  }, [customers, q]);

  return (
    <div className="panel">
      <input
        type="search"
        placeholder="Search customers by name or phone…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul className="results">
        {matches.map((c) => (
          <li key={c.id}>
            <button type="button" className="result" onClick={() => onPick(c)}>
              <strong>{fullName(c)}</strong>
              <span className="muted small">{[c.phone, c.address].filter(Boolean).join(' · ')}</span>
            </button>
          </li>
        ))}
      </ul>
      {q.trim() && matches.length === 0 && <p className="muted small">No matching customer.</p>}
      <button type="button" className="btn ghost" onClick={() => onNew(q)}>
        ＋ New customer{q.trim() ? ` “${q.trim()}”` : ''}
      </button>
    </div>
  );
}

/* ------------------------------ field groups ------------------------------ */

// Renders fields in order. Fields sharing a `group` name are collected into one
// <fieldset> placed where the group's first field appears.
function FieldList({ fields, values, options, onChange }) {
  const blocks = [];
  const groups = new Map();
  fields.forEach((f) => {
    if (!f.group) return blocks.push({ fields: [f] });
    if (!groups.has(f.group)) {
      const b = { group: f.group, fields: [] };
      groups.set(f.group, b);
      blocks.push(b);
    }
    groups.get(f.group).fields.push(f);
  });

  const row = (f) => (
    <label key={f.key} className="field">
      <span>
        {f.label}
        {f.required && <em> *</em>}
      </span>
      <Input
        field={f}
        value={values[f.key]}
        options={optionsFor(options, f)}
        onChange={(v) => onChange(f.key, v)}
      />
    </label>
  );

  return (
    <>
      {blocks.map((b) =>
        b.group ? (
          <fieldset key={`group:${b.group}`} className="field-group">
            <legend>{b.group}</legend>
            {b.fields.map(row)}
          </fieldset>
        ) : (
          row(b.fields[0])
        )
      )}
    </>
  );
}

/* ------------------------------ inputs ------------------------------ */

function Input({ field, value, onChange, options = [] }) {
  const common = {
    value,
    required: field.required,
    autoComplete: field.autoComplete,
    onChange: (e) => onChange(e.target.value),
  };
  switch (field.type) {
    case 'checkbox':
      return <input type="checkbox" required={field.required}  checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />;
    case 'select':
      return <SelectOther field={field} value={value} onChange={onChange} options={options} />;
    case 'textarea':
      return <textarea rows={3} {...common} />;
    case 'money':
      return <input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00" {...common} />;
    case 'number':
      return <input type="number" inputMode="numeric" {...common} />;
    case 'tel':
      return <input type="tel" inputMode="tel" {...common} />;
    case 'date':
      return <input type="date" {...common} />;
    default:
      return <input type="text" {...common} />;
  }
}

// Dropdown with an "Other..." choice that reveals a text box for a brand-new value.
function SelectOther({ field, value, onChange, options }) {
  const match = options.find((o) => o.toLowerCase() === String(value).trim().toLowerCase());
  const [other, setOther] = useState(Boolean(String(value).trim()) && !match);

  const onSelect = (v) => {
    if (v === OTHER) {
      setOther(true);
      onChange('');
    } else {
      setOther(false);
      onChange(v);
    }
  };

  return (
    <>
      <select
        required={field.required}
        value={other ? OTHER : match ?? ''}
        onChange={(e) => onSelect(e.target.value)}
      >
        <option value="">Select…</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
        <option value={OTHER}>Other (add new)…</option>
      </select>
      {other && (
        <input
          type="text"
          className="other-input"
          autoFocus
          required
          placeholder={`New ${field.label.toLowerCase()}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </>
  );
}

/* ---------------------------- settings ---------------------------- */

function Settings({ config, onSave, onClear }) {
  const [url, setUrl] = useState(config.url);
  const [token, setToken] = useState(config.token);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState('');

  const test = async () => {
    setTesting(true);
    setMsg('');
    api.saveConfig({ url, token });
    try {
      const { customers, orders } = await api.listAll();
      setMsg(`✓ Connected. ${customers.length} customer(s), ${orders.length} order(s) found.`);
    } catch (e) {
      setMsg(`✗ ${e.message}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ url, token });
      }}
    >
      <h2>Connect your Google Sheet</h2>
      <p className="muted">
        Paste the Web App URL from your Apps Script deployment and the secret you set in
        <code> Code.gs</code>. These are stored only on this device.
      </p>
      <label className="field">
        <span>Web App URL</span>
        <input
          type="url"
          required
          placeholder="https://script.google.com/macros/s/…/exec"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Secret token</span>
        <input
          type="password"
          required
          autoComplete="off"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
      </label>
      {msg && <div className={`banner ${msg.startsWith('✓') ? 'ok' : 'error'}`}>{msg}</div>}
      <div className="actions">
        <button className="btn primary" type="submit">
          Save
        </button>
        <button className="btn ghost" type="button" onClick={test} disabled={testing || !url || !token}>
          {testing ? 'Testing…' : 'Test connection'}
        </button>
      </div>
      {config.url && (
        <div className="danger">
          <button type="button" className="btn link" onClick={onClear}>
            Disconnect this device
          </button>
        </div>
      )}
    </form>
  );
}
