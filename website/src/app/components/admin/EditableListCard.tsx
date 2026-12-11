import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Plus, Trash2, GripVertical, Loader2 } from 'lucide-react';

export type EditableListRow = {
  id: number;
  sort_order: number;
  is_active: boolean;
  [key: string]: unknown;
};

type FieldConfig = {
  key: string;
  placeholder: string;
};

type EditableListCardProps = {
  title: string;
  description?: string;
  rows: EditableListRow[];
  fields: FieldConfig[];
  onInsert: (values: Record<string, string>) => Promise<void>;
  onUpdate: (row: EditableListRow) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
};

function EditableListCard({ title, description, rows, fields, onInsert, onUpdate, onDelete }: EditableListCardProps) {
  const [drafts, setDrafts] = useState<Record<number, EditableListRow>>({});
  const [newValues, setNewValues] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);

  const getRow = (row: EditableListRow) => drafts[row.id] ?? row;

  const updateDraft = (row: EditableListRow, key: string, value: unknown) => {
    const current = getRow(row);
    setDrafts(prev => ({ ...prev, [row.id]: { ...current, [key]: value } }));
  };

  const handleSave = async (row: EditableListRow) => {
    setSavingId(row.id);
    try {
      await onUpdate(getRow(row));
      setDrafts(prev => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleAdd = async () => {
    setAdding(true);
    try {
      await onInsert(newValues);
      setNewValues({});
    } finally {
      setAdding(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.map(row => {
          const current = getRow(row);
          return (
            <div key={row.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 p-2">
              <GripVertical className="h-4 w-4 shrink-0 text-neutral-400" />
              {fields.map(field => (
                <Input
                  key={field.key}
                  value={String(current[field.key] ?? '')}
                  placeholder={field.placeholder}
                  onChange={e => updateDraft(row, field.key, e.target.value)}
                  className="h-8 min-w-[120px] flex-1"
                />
              ))}
              <Switch checked={Boolean(current.is_active)} onCheckedChange={checked => updateDraft(row, 'is_active', checked)} />
              <Button size="sm" variant="secondary" disabled={savingId === row.id} onClick={() => handleSave(row)}>
                {savingId === row.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save'}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                disabled={deletingId === row.id}
                onClick={async () => {
                  setDeletingId(row.id);
                  try {
                    await onDelete(row.id);
                  } finally {
                    setDeletingId(null);
                  }
                }}
              >
                <Trash2 className="h-4 w-4 text-red-500" />
              </Button>
            </div>
          );
        })}

        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border p-2">
          <Plus className="h-4 w-4 shrink-0 text-neutral-400" />
          {fields.map(field => (
            <Input
              key={field.key}
              value={newValues[field.key] ?? ''}
              placeholder={field.placeholder}
              onChange={e => setNewValues(prev => ({ ...prev, [field.key]: e.target.value }))}
              className="h-8 min-w-[120px] flex-1"
            />
          ))}
          <Button size="sm" disabled={adding} onClick={handleAdd}>
            {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Add'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default EditableListCard;
