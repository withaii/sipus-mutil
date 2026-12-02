import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ClipboardList,
  Plus,
  Trash2,
  UserRound,
} from 'lucide-react';
import api from '../services/api';
import BookPicker from '../components/BookPicker';
import {
  date,
  rupiah,
  Dialog,
  Field,
  Table,
  SearchBox,
  LoanStatus,
  Status,
  matches,
} from '../components/Common';
export function Borrow({ members, books, loans, calendar, reload }) {
  const [nis, setNis] = useState(''),
    [verified, verify] = useState(''),
    [bookId, setBook] = useState(''),
    [quantity, setQty] = useState('1'),
    [items, setItems] = useState([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const student = members.find((m) => m.member_code === verified && verified),
    book = books.find((b) => String(b.id) === bookId);
  const active = loans.filter((l) => l.member_id === student?.id && l.state !== 'Selesai');
  const debts = active.filter((l) => ['Terlambat', 'Menunggu pelunasan'].includes(l.state));
  const held = active.reduce((sum, l) => sum + (l.received_date ? 0 : l.quantity), 0);
  const remainingQuota = Math.max(0, 3 - held);
  const selectedQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const remaining = Math.max(0, remainingQuota - selectedQty);
  const eligible = student?.status === 'active' && !debts.length && remainingQuota > 0;
  const inListQty = items.find((item) => item.book.id === book?.id)?.quantity || 0;
  const availableStock = Math.max(0, (book?.stock || 0) - inListQty);
  const availableBooks = books.filter((b) => {
    const used = items.find((item) => item.book.id === b.id)?.quantity || 0;
    return !b.archived && b.stock - used > 0;
  });
  const max = Math.min(remaining, availableStock);
  const validQuantity =
    book &&
    Number.isInteger(+quantity) &&
    +quantity >= 1 &&
    +quantity <= max;

  function addItem() {
    if (!validQuantity) return;
    const qty = Number(quantity);
    setItems((prev) => {
      const existing = prev.find((item) => item.book.id === book.id);
      if (existing) {
        return prev.map((item) =>
          item.book.id === book.id
            ? { ...item, quantity: item.quantity + qty }
            : item,
        );
      }
      return [...prev, { book, quantity: qty }];
    });
    setBook('');
    setQty('1');
    setError('');
  }

  function removeItem(id) {
    setItems((prev) => prev.filter((item) => item.book.id !== id));
    setError('');
  }

  async function save() {
    if (!items.length) return;
    setBusy(true);
    setError('');
    try {
      const v = await api.post('/loans', {
        member_id: student.id,
        items: items.map((item) => ({
          book_id: item.book.id,
          quantity: item.quantity,
        })),
      });
      const codes = v.items.map((x) => x.borrow_code).join(', ');
      reload(
        'Pinjaman ' +
          codes +
          ' tersimpan. Jatuh tempo ' +
          date(v.due_date) +
          '.',
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="split circulation-layout">
      <section className="panel circulation-form">
        <h2 className="panel-title">
          <UserRound size={21} aria-hidden="true" /> Verifikasi siswa
        </h2>
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            verify(nis.trim());
            setItems([]);
            setBook('');
            setQty('1');
            setError('');
          }}
        >
          <Field label="Nomor induk siswa (NIS)">
            <input
              required
              inputMode="numeric"
              placeholder="Masukkan NIS"
              value={nis}
              onChange={(e) => {
                setNis(e.target.value);
                verify('');
                setItems([]);
                setBook('');
                setQty('1');
                setError('');
              }}
            />
          </Field>
          <button type="submit" disabled={!nis.trim()}>
            Cek NIS <ArrowRight size={16} aria-hidden="true" />
          </button>
        </form>
        {verified &&
          (student ? (
            <div className="student-verification">
              <h3>{student.name}</h3>
              <p>
                NIS {student.member_code} · {student.class_name}
              </p>
              <p>
                Sedang dipegang {held} dari 3 eksemplar · Dipilih {selectedQty} · Sisa kuota {remaining}
              </p>
              <Status error={!eligible}>
                {student.status !== 'active'
                  ? 'Status siswa nonaktif.'
                  : debts.length
                    ? 'Selesaikan semua tunggakan sebelum meminjam lagi.'
                    : remainingQuota === 0
                      ? 'Kuota peminjaman penuh.'
                      : remaining === 0
                        ? 'Kuota tersisa sudah terisi di daftar pinjaman.'
                        : 'Siswa aktif dan layak meminjam.'}
              </Status>
              {debts.map((debt) => (
                <Link
                  key={debt.id}
                  className="collection-link"
                  to={
                    '/sirkulasi/kembali?q=' +
                    encodeURIComponent(debt.borrow_code)
                  }
                >
                  {debt.title} · {rupiah(debt.fine)}{' '}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              ))}
            </div>
          ) : (
            <Status error>NIS tidak ditemukan.</Status>
          ))}
        <hr />
        <h2 className="panel-title">
          <BookOpen size={21} aria-hidden="true" /> Pilih koleksi
        </h2>
        {!student && (
          <p>Verifikasi NIS siswa yang layak meminjam untuk memilih buku.</p>
        )}
        <fieldset disabled={!eligible || busy || remaining === 0} className="book-selection">
          <div className="loan-fields">
            <BookPicker
              books={availableBooks}
              selected={book}
              onPick={(item) => {
                setBook(String(item.id));
                setQty('1');
                setError('');
              }}
            />
            <Field label="Jumlah eksemplar">
              <input
                type="number"
                min="1"
                max={max || 1}
                disabled={!book}
                value={quantity}
                onChange={(e) => setQty(e.target.value)}
              />
            </Field>
          </div>
          {book && (
            <p className={!validQuantity ? 'field-error' : undefined}>
              {!validQuantity && 'Periksa jumlah yang dipilih. '}
              Tersedia {availableStock} eksemplar
              {book.shelf ? ' di rak ' + book.shelf : ''}. Maksimal {max} untuk ditambahkan.
            </p>
          )}
          <div className="actions" style={{ marginTop: '0.75rem' }}>
            <button
              type="button"
              className="secondary"
              disabled={!validQuantity}
              onClick={addItem}
            >
              <Plus size={16} aria-hidden="true" /> Tambah ke daftar
            </button>
          </div>
        </fieldset>
      </section>
      <section className="panel summary">
        <h2 className="panel-title">
          <ClipboardList size={21} aria-hidden="true" /> Ringkasan pinjaman
        </h2>
        <dl>
          <dt>Peminjam</dt>
          <dd>{student?.name || 'Belum dipilih'}</dd>
          <dt>Tanggal pinjam</dt>
          <dd>{date(calendar.today)}</dd>
          <div className="due-preview">
            <dt>
              <CalendarDays size={15} aria-hidden="true" /> Jatuh tempo
            </dt>
            <dd>{date(calendar.due)}</dd>
          </div>
          <dt>Total dipilih</dt>
          <dd>{selectedQty} eksemplar (sisa kuota {remaining})</dd>
        </dl>
        <div style={{ margin: '1rem 0' }}>
          <strong>Daftar buku ({items.length})</strong>
          {items.length ? (
            <ul style={{ listStyle: 'none', padding: 0, margin: '0.5rem 0 0', display: 'grid', gap: '0.5rem' }}>
              {items.map((item) => (
                <li
                  key={item.book.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    padding: '0.5rem 0.75rem',
                    border: '1px solid #d7e2dd',
                    borderRadius: '8px',
                  }}
                >
                  <div>
                    <div><b>{item.book.title}</b></div>
                    <small>{item.quantity} eksemplar</small>
                  </div>
                  <button
                    type="button"
                    className="linkbtn danger"
                    disabled={busy}
                    onClick={() => removeItem(item.book.id)}
                  >
                    <Trash2 size={15} aria-hidden="true" /> Hapus
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ margin: '0.35rem 0 0' }}>Belum ada buku ditambahkan.</p>
          )}
        </div>
        <Status error>{error}</Status>
        <button
          disabled={busy || !eligible || !items.length || selectedQty > remainingQuota}
          onClick={save}
        >
          <Check size={17} aria-hidden="true" />{' '}
          {busy ? 'Menyimpan…' : 'Konfirmasi peminjaman'}
        </button>
      </section>
    </div>
  );
}
export function Returns({ loans, reload }) {
  const [params] = useSearchParams(),
    [q, setQ] = useState(params.get('q') || ''),
    [filter, setFilter] = useState('Aktif'),
    [selected, setSelected] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const payment = selected?.state === 'Menunggu pelunasan';
  async function submit() {
    setBusy(true);
    setError('');
    try {
      const result = await api.post(
        '/loans/' + selected.id + '/' + (payment ? 'pay' : 'receive'),
        { amount: selected.fine },
      );
      setSelected(null);
      reload(selected.borrow_code + ' · ' + result.state + '.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="toolbar list-toolbar">
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder="Cari kode pinjam, NIS, siswa, atau judul"
        />
        <select
          aria-label="Status pinjaman"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option>Aktif</option>
          <option>Selesai</option>
          <option>Semua</option>
        </select>
      </div>
      <section className="panel flush">
        <Table
          pageSize={10}
          filterKey={JSON.stringify([q, filter])}
          label="Daftar pengembalian"
          empty="Tidak ada pinjaman untuk pencarian dan status ini."
          headers={[
            'Peminjam',
            'Buku',
            'Jatuh tempo',
            'Denda',
            'Status',
            'Tindakan',
          ]}
          rows={loans
            .filter(
              (l) =>
                (filter === 'Semua' ||
                  (filter === 'Selesai') === (l.state === 'Selesai')) &&
                matches(
                  q,
                  l.member_name,
                  l.member_code,
                  l.title,
                  l.borrow_code,
                ),
            )
            .map((l) => ({
              id: l.id,
              cells: [
                <>
                  <b>{l.member_name}</b>
                  <small>
                    {l.member_code} · {l.borrow_code}
                  </small>
                </>,
                l.title + ' × ' + l.quantity,
                date(l.due_date),
                rupiah(l.fine),
                <LoanStatus state={l.state} />,
                <button
                  className="linkbtn"
                  onClick={() => {
                    setSelected(l);
                    setError('');
                  }}
                >
                  Rincian
                </button>,
              ],
            }))}
        />
      </section>
      {selected && (
        <Dialog
          title="Rincian pengembalian"
          onClose={() => {
            if (!busy) setSelected(null);
          }}
        >
          <div className="record-heading">
            <code>{selected.borrow_code}</code>
            <LoanStatus state={selected.state} />
          </div>
          <h3>
            {selected.title} × {selected.quantity}
          </h3>
          <p>
            {selected.member_name} · NIS {selected.member_code}
          </p>
          <div className={'fine-preview' + (selected.fine ? ' has-fine' : '')}>
            <span>Denda keterlambatan</span>
            <strong>{rupiah(selected.fine)}</strong>
            <small>
              {selected.late_days} hari sekolah × {selected.quantity} buku ×
              Rp2.000
            </small>
          </div>
          <dl className="record-grid">
            <div>
              <dt>Tanggal pinjam</dt>
              <dd>{date(selected.borrow_date)}</dd>
            </div>
            <div>
              <dt>Jatuh tempo</dt>
              <dd>{date(selected.due_date)}</dd>
            </div>
            <div>
              <dt>Diterima fisik</dt>
              <dd>
                {date(selected.received_date)}
                {selected.received_by_name && (
                  <small>{selected.received_by_name}</small>
                )}
              </dd>
            </div>
            <div>
              <dt>Dilunasi</dt>
              <dd>
                {date(selected.paid_date)}
                {selected.paid_by_name && (
                  <small>{selected.paid_by_name}</small>
                )}
              </dd>
            </div>
          </dl>
          {payment && (
            <Status>Stok kembali tersedia setelah denda dilunasi.</Status>
          )}
          <Status error>{error}</Status>
          {selected.state !== 'Selesai' && (
            <button disabled={busy} onClick={submit}>
              {busy
                ? 'Menyimpan…'
                : payment
                  ? 'Konfirmasi pembayaran tunai ' + rupiah(selected.fine)
                  : 'Catat buku diterima fisik'}
            </button>
          )}
        </Dialog>
      )}
    </>
  );
}
