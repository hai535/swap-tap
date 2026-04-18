import { useMemo, useState } from 'react';
import type { Subnet } from '../lib/subnets';

interface Props {
  subnets: Subnet[];
  onSelect: (s: Subnet) => void;
  onClose: () => void;
}

export function SubnetPicker({ subnets, onSelect, onClose }: Props) {
  const [q, setQ] = useState('');

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return subnets;
    return subnets.filter((s) =>
      s.name.toLowerCase().includes(needle) ||
      s.symbol.toLowerCase().includes(needle) ||
      String(s.netuid).includes(needle),
    );
  }, [subnets, q]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Select a subnet</h3>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-search">
          <input
            autoFocus
            placeholder="Search by name, symbol or netuid"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="modal-list">
          {filtered.length === 0 && <div className="loading">No matches</div>}
          {filtered.map((s) => {
            const priceTao = Number(s.priceRaoPerAlpha) / 1e9;
            return (
              <button key={s.netuid} className="subnet-row" onClick={() => onSelect(s)}>
                <div className="ava">{s.symbol}</div>
                <div className="info">
                  <div className="name">{s.name}</div>
                  <div className="submeta">
                    <span>SN{s.netuid}</span>
                    <span>{(Number(s.taoInRao) / 1e9).toFixed(1)} τ pool</span>
                  </div>
                </div>
                <div className="price">{priceTao.toFixed(6)} τ</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
