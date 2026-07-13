import React, { useEffect, useRef, useState } from "react";

// Dropdown multi-seleção com busca, "todos"/"limpar" e fechamento ao clicar fora.
// value = array de strings selecionadas; onChange recebe o novo array.
export default function MultiSelect({
  label,
  options,
  value,
  onChange,
  placeholderTodos = "Todos",
  searchable = true,
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    function onDoc(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const toggle = (opt) =>
    onChange(value.includes(opt) ? value.filter((x) => x !== opt) : [...value, opt]);

  const filtered = q
    ? options.filter((o) => o.toLowerCase().includes(q.toLowerCase()))
    : options;

  const resumo =
    value.length === 0
      ? placeholderTodos
      : value.length === 1
      ? value[0]
      : `${value.length} selecionados`;

  return (
    <div className="field ms" ref={ref}>
      {label && <label>{label}</label>}
      <button
        type="button"
        className="ms-btn"
        onClick={() => setOpen((o) => !o)}
        title={value.join(", ")}
      >
        <span className="ms-resumo notranslate">{resumo}</span>
        <span className="ms-caret">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="ms-pop">
          <div className="ms-actions">
            <span className="chip" onClick={() => onChange(options.slice())}>
              Selecionar todos
            </span>
            <span className="chip" onClick={() => onChange([])}>
              Limpar
            </span>
          </div>
          {searchable && (
            <input
              className="ms-search"
              placeholder="Buscar…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              autoFocus
            />
          )}
          <div className="ms-list">
            {filtered.length ? (
              filtered.map((opt) => (
                <label key={opt} className="ms-opt notranslate">
                  <input
                    type="checkbox"
                    checked={value.includes(opt)}
                    onChange={() => toggle(opt)}
                  />
                  <span>{opt}</span>
                </label>
              ))
            ) : (
              <div className="ms-empty">Nada encontrado.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
