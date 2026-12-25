import React, { useMemo, useState } from 'react';
import {
  Plus,
  MagnifyingGlass as Search,
  PencilSimple as Pencil,
} from '@phosphor-icons/react';
import { usePharmacy } from '../context/PharmacyContext';
import { Modal, StatusBadge } from '../components/UiPrimitives';
import type { Product, ProductCategory } from '../types';
import { formatCurrency } from '../utils/format';

const CATEGORIES: ProductCategory[] = [
  'Pain & Fever',
  'Antibiotics',
  'Diabetes Care',
  'Heart & BP',
  'Vitamins',
  'First Aid',
  'Allergy & Cold',
  'Digestive Health',
];

export function ProductsView() {
  const { state, getProductStock, addProduct, updateProduct, setActiveRoute } = usePharmacy();
  const [search, setSearch] = useState('');
  const [rxFilter, setRxFilter] = useState<'all' | 'rx' | 'otc'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const [form, setForm] = useState<Omit<Product, 'id'>>({
    sku: '',
    barcode: '',
    name: '',
    description: '',
    category: 'Pain & Fever',
    rxRequired: false,
    price: 12.0,
    costPrice: 6.5,
    reorderThreshold: 50,
    unitLabel: 'units',
    manufacturer: 'Apex Generics',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products.filter((p) => {
      if (rxFilter === 'rx' && !p.rxRequired) return false;
      if (rxFilter === 'otc' && p.rxRequired) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.products, search, rxFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      sku: `MED-${Math.floor(100 + Math.random() * 900)}`,
      barcode: `89012345${Math.floor(10000 + Math.random() * 89999)}`,
      name: '',
      description: '',
      category: 'Pain & Fever',
      rxRequired: false,
      price: 12.0,
      costPrice: 6.5,
      reorderThreshold: 50,
      unitLabel: 'units',
      manufacturer: 'Apex Generics',
    });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    const { id: _id, ...rest } = p;
    setForm(rest);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (editing) {
      updateProduct({ ...form, id: editing.id });
    } else {
      addProduct(form);
    }
    setModalOpen(false);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-light-on-surface">
            Products Catalog
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            Manage SKUs, barcodes, Rx dispensing controls, retail pricing, and reorder thresholds.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark transition-colors text-sm font-semibold whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-[18px] h-[18px]" />
          <span>Add Product</span>
        </button>
      </div>

      <section className="bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 lg:p-5 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex items-center flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter catalog by name, SKU, or category..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-sm focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                ['all', 'All SKUs'],
                ['otc', 'OTC'],
                ['rx', 'Rx Required'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRxFilter(val)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                  rxFilter === val
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">Product</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">SKU</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Category</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Class</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Cost</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Price</th>
                <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Eligible Stock</th>
                <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.map((p) => {
                const { total } = getProductStock(p.id);
                return (
                  <tr key={p.id} className="hover:bg-light-surface-container-low transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex flex-col">
                        <span className="text-sm font-medium text-light-on-surface">{p.name}</span>
                        <span className="text-xs text-light-on-surface-variant">{p.manufacturer}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-light-on-surface-variant whitespace-nowrap">
                      {p.sku}
                    </td>
                    <td className="px-3 py-3 text-sm text-light-on-surface-variant whitespace-nowrap">
                      {p.category}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge
                        variant={p.rxRequired ? 'warning' : 'success'}
                        label={p.rxRequired ? 'Rx' : 'OTC'}
                      />
                    </td>
                    <td className="px-3 py-3 text-sm text-light-on-surface-variant tabular-nums text-right">
                      {formatCurrency(p.costPrice, state.settings.currency)}
                    </td>
                    <td className="px-3 py-3 text-sm font-semibold text-light-on-surface tabular-nums text-right">
                      {formatCurrency(p.price, state.settings.currency)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setActiveRoute('inventory')}
                        className="text-sm font-medium text-primary hover:underline tabular-nums"
                      >
                        {total} {p.unitLabel}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        aria-label={`Edit ${p.name}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-light-outline-variant text-xs font-semibold text-light-on-surface hover:bg-light-surface-container"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add New Product'}
        subtitle="Configure pricing, barcode, and prescription requirements."
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Product Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">SKU</label>
              <input
                required
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant font-mono text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ProductCategory })}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Cost</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Retail Price</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[13px] font-medium">Reorder Qty</label>
              <input
                type="number"
                required
                value={form.reorderThreshold}
                onChange={(e) => setForm({ ...form, reorderThreshold: Number(e.target.value) })}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm tabular-nums"
              />
            </div>
          </div>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.rxRequired}
              onChange={(e) => setForm({ ...form, rxRequired: e.target.checked })}
              className="w-4 h-4 rounded border-light-outline text-primary focus:ring-primary"
            />
            <span>Requires licensed pharmacist prescription verification (Rx)</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[42px] px-4 rounded-lg border border-light-outline-variant text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-primary-dark"
            >
              {editing ? 'Save Product' : 'Add Product'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
