import React, { useEffect, useState, useCallback } from 'react';
import axiosInstance from '../api/axiosInstance';
import Card from '../components/Card';
import Modal from '../components/Modal';
import { formatPKR, formatDate } from '../utils/format';
import { SkeletonTable } from '../components/Skeleton';
import { Trash2, Edit2, Plus, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const Transactions = () => {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const toast = useToast();

  const [formData, setFormData] = useState({
    type: 'expense',
    category: '',
    amount: '',
    description: '',
    date: new Date().toISOString().split('T')[0]
  });

  const fetchTransactions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await axiosInstance.get('/transactions');
      setTransactions(res.data.data);
    } catch (err) {
      toast.error('Failed to load transactions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const handleOpenCreate = () => {
    setFormData({
      type: 'expense',
      category: '',
      amount: '',
      description: '',
      date: new Date().toISOString().split('T')[0]
    });
    setEditingId(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (t) => {
    setFormData({ 
      type: t.type,
      category: t.category,
      amount: t.amount, 
      description: t.description || '',
      date: new Date(t.date).toISOString().split('T')[0] 
    });
    setEditingId(t._id);
    setModalOpen(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this transaction?')) return;
    try {
      await axiosInstance.delete(`/transactions/${id}`);
      setTransactions(prev => prev.filter(t => t._id !== id));
      toast.success('Transaction deleted');
    } catch (err) {
      toast.error('Failed to delete transaction');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.category || !formData.amount) {
      toast.error('Category and amount are required');
      return;
    }
    setSubmitting(true);
    try {
      const payload = { ...formData, amount: Number(formData.amount) };
      if (editingId) {
        const res = await axiosInstance.put(`/transactions/${editingId}`, payload);
        setTransactions(prev => prev.map(t => t._id === editingId ? res.data.data : t));
        toast.success('Transaction updated');
      } else {
        const res = await axiosInstance.post('/transactions', payload);
        setTransactions(prev => [res.data.data, ...prev]);
        toast.success('Transaction recorded');
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save transaction');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-header-left">
          <h1>Personal Transactions</h1>
          <p>Track your private income and personal daily expenses</p>
        </div>
        <button className="btn btn-primary" onClick={handleOpenCreate}>
          <Plus size={16} /> Add Transaction
        </button>
      </div>

      <div className="card" style={{ padding: 0 }}>
        {loading ? (
          <SkeletonTable rows={5} />
        ) : transactions.length === 0 ? (
          <div className="empty-state">
            <Plus size={40} />
            <h3>No personal transactions yet</h3>
            <p>Keep your finances organized by adding your first transaction.</p>
            <button className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={handleOpenCreate}>
              <Plus size={16} /> Add Transaction
            </button>
          </div>
        ) : (
          <div className="responsive-table">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Type</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map(t => (
                  <tr key={t._id}>
                    <td style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                      {formatDate(t.date)}
                    </td>
                    <td style={{ fontWeight: 600 }}>{t.category}</td>
                    <td style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
                      {t.description || '—'}
                    </td>
                    <td>
                      <span className={`badge ${t.type === 'income' ? 'badge-cleared' : 'badge-inactive'}`}>
                        {t.type === 'income' ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}
                        {t.type.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: t.type === 'income' ? 'var(--color-income)' : 'var(--color-expense)' }}>
                      {t.type === 'income' ? '+' : '-'}{formatPKR(t.amount)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '0.25rem', justifyContent: 'flex-end' }}>
                        <button className="btn btn-ghost btn-sm" onClick={() => handleOpenEdit(t)} title="Edit">
                          <Edit2 size={15} />
                        </button>
                        <button className="btn btn-ghost btn-sm" style={{ color: 'var(--color-error)' }} onClick={() => handleDelete(t._id)} title="Delete">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal 
        isOpen={modalOpen} 
        onClose={() => setModalOpen(false)} 
        title={editingId ? 'Edit Transaction' : 'Add Transaction'}
        footer={
          <>
            <button className="btn btn-outline" onClick={() => setModalOpen(false)} disabled={submitting}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={handleSubmit} disabled={submitting}>
              {submitting ? 'Saving...' : editingId ? 'Update' : 'Add Transaction'}
            </button>
          </>
        }
      >
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Type</label>
            <select 
              className="form-input form-select"
              value={formData.type} 
              onChange={e => setFormData(p => ({ ...p, type: e.target.value }))}
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Category *</label>
            <input 
              className="form-input"
              placeholder="e.g. Salary, Groceries, Shopping" 
              value={formData.category} 
              onChange={e => setFormData(p => ({ ...p, category: e.target.value }))} 
              required 
            />
          </div>

          <div className="form-group">
            <label className="form-label">Amount (Rs.) *</label>
            <input 
              className="form-input"
              type="number" 
              step="any" 
              min="0.01"
              placeholder="0.00" 
              value={formData.amount} 
              onChange={e => setFormData(p => ({ ...p, amount: e.target.value }))} 
              required 
            />
          </div>

          <div className="form-group">
            <label className="form-label">Date</label>
            <input 
              className="form-input"
              type="date" 
              value={formData.date} 
              onChange={e => setFormData(p => ({ ...p, date: e.target.value }))} 
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Description (Optional)</label>
            <input 
              className="form-input"
              placeholder="e.g. Monthly grocery run" 
              value={formData.description} 
              onChange={e => setFormData(p => ({ ...p, description: e.target.value }))} 
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Transactions;
