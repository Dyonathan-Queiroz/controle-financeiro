import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { currentMonth } from "./format";
import type { Transaction, TxType } from "./types";

type TxEditorState = { open: boolean; transaction?: Transaction; defaultType?: TxType };

type AppCtx = {
  month: string;
  setMonth: (m: string) => void;
  txEditor: TxEditorState;
  openNewTransaction: (type?: TxType) => void;
  openEditTransaction: (tx: Transaction) => void;
  closeTransaction: () => void;
};

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [month, setMonth] = useState(currentMonth());
  const [txEditor, setTxEditor] = useState<TxEditorState>({ open: false });

  const openNewTransaction = useCallback(
    (type?: TxType) => setTxEditor({ open: true, defaultType: type }),
    [],
  );
  const openEditTransaction = useCallback(
    (tx: Transaction) => setTxEditor({ open: true, transaction: tx }),
    [],
  );
  const closeTransaction = useCallback(() => setTxEditor({ open: false }), []);

  return (
    <Ctx.Provider
      value={{ month, setMonth, txEditor, openNewTransaction, openEditTransaction, closeTransaction }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp fora do AppProvider");
  return ctx;
}
