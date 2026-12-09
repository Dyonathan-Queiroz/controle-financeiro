import { useMutation } from "@tanstack/react-query";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button, Card, ColorPicker, ConfirmDialog, EmptyState, Field, Input, Modal, PageLoader } from "@/components/ui";
import { api, invalidateFinance, queryClient } from "@/lib/api";
import { useCategories } from "@/lib/queries";
import { PALETTE, type Category, type CategoryKind } from "@/lib/types";

function invalidate() {
  queryClient.invalidateQueries({ queryKey: ["categories"] });
  invalidateFinance();
}

function CategoryForm({
  category,
  defaultKind,
  onClose,
}: {
  category?: Category;
  defaultKind: CategoryKind;
  onClose: () => void;
}) {
  const [name, setName] = useState(category?.name ?? "");
  const [kind, setKind] = useState<CategoryKind>(category?.kind ?? defaultKind);
  const [color, setColor] = useState(category?.color ?? PALETTE[0]);

  const save = useMutation({
    mutationFn: (body: object) =>
      category
        ? api(`/categories/${category.id}`, { method: "PUT", body })
        : api("/categories", { method: "POST", body }),
    onSuccess: () => {
      invalidate();
      toast.success(category ? "Categoria atualizada" : "Categoria criada");
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate({ name: name.trim(), kind, color });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={category ? "Editar categoria" : "Nova categoria"}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="cat-form" loading={save.isPending}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="cat-form" onSubmit={submit} className="space-y-4">
        <Field label="Nome">
          <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(["despesa", "receita"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={
                "rounded-lg py-2 text-sm font-medium transition " +
                (kind === k
                  ? k === "despesa"
                    ? "bg-rose-600 text-white"
                    : "bg-emerald-600 text-white"
                  : "text-slate-600 dark:text-slate-400")
              }
            >
              {k === "despesa" ? "Despesa" : "Receita"}
            </button>
          ))}
        </div>
        <Field label="Cor">
          <ColorPicker value={color} onChange={setColor} colors={PALETTE} />
        </Field>
      </form>
    </Modal>
  );
}

export function Categories() {
  const { data, isLoading } = useCategories();
  const [form, setForm] = useState<{ category?: Category; kind: CategoryKind } | null>(null);
  const [toDelete, setToDelete] = useState<Category | null>(null);

  const del = useMutation({
    mutationFn: (id: number) => api(`/categories/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      toast.success("Categoria excluída");
      setToDelete(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const section = (kind: CategoryKind, title: string) => {
    const items = (data ?? []).filter((c) => c.kind === kind);
    return (
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <h2 className="font-semibold">{title}</h2>
          <Button variant="ghost" size="sm" onClick={() => setForm({ kind })}>
            <Plus className="h-4 w-4" /> Adicionar
          </Button>
        </div>
        {items.length === 0 ? (
          <EmptyState icon={<Tags className="h-6 w-6" />} title="Nenhuma categoria" />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((c) => (
              <li key={c.id} className="group flex items-center gap-3 px-5 py-2.5">
                <span className="h-3 w-3 rounded-full" style={{ background: c.color }} />
                <span className="flex-1 text-sm">{c.name}</span>
                <div className="flex gap-1 transition sm:opacity-0 sm:group-hover:opacity-100">
                  <Button variant="ghost" size="icon" onClick={() => setForm({ category: c, kind: c.kind })} aria-label="Editar">
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => setToDelete(c)} aria-label="Excluir">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Categorias</h1>
        <p className="text-sm text-slate-500">Seu plano de contas: como você classifica receitas e despesas</p>
      </div>
      {isLoading ? (
        <PageLoader />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {section("despesa", "Despesas")}
          {section("receita", "Receitas")}
        </div>
      )}
      {form && <CategoryForm category={form.category} defaultKind={form.kind} onClose={() => setForm(null)} />}
      <ConfirmDialog
        open={!!toDelete}
        title="Excluir categoria"
        message={`Excluir "${toDelete?.name}"? Os lançamentos dessa categoria ficarão sem categoria e os orçamentos dela serão removidos.`}
        loading={del.isPending}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && del.mutate(toDelete.id)}
      />
    </div>
  );
}
