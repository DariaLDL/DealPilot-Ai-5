import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetSupplierComparisonProjectsQueryKey,
  useCreateSupplierComparisonProject,
  useCreateSupplierComparisonSupplier,
  useDeleteSupplierComparisonProject,
  useDeleteSupplierComparisonSupplier,
  useGetSupplierComparisonProjects,
  useUpdateSupplierComparisonProject,
  useUpdateSupplierComparisonSupplier,
  type SupplierComparisonProject,
  type SupplierComparisonProjectInput,
  type SupplierComparisonSupplier,
  type SupplierComparisonSupplierInput,
} from '@workspace/api-client-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AlertTriangle, ArrowDown, Check, Clock3, Download, FilePlus2, LoaderCircle, Pencil, Plus, Scale, Trash2, Truck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  calculateSupplierTotalCostKopecks,
  formatRublesFromKopecks,
  getSupplierComparisonLeaders,
  paymentComparisonNote,
  paymentTypeLabels,
} from '../lib/supplier-comparison';
import { downloadSupplierComparisonPdf } from '../lib/supplier-comparison-pdf';
import './supplier-comparison.css';

const projectSchema = z.object({
  title: z.string().trim().min(1, 'Укажите название проекта').max(200),
  subject: z.string().max(500),
  notes: z.string().max(4000),
});
type ProjectFormValues = z.infer<typeof projectSchema>;

const numericOptional = (label: string, integer = false, min = 0) => z.string().refine((value) => {
  if (!value.trim()) return true;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && (integer ? Number.isInteger(number) : true);
}, `Проверьте значение: ${label}`);
const supplierSchema = z.object({
  name: z.string().trim().min(1, 'Укажите название поставщика').max(200),
  contactName: z.string().max(200),
  phone: z.string().max(80),
  email: z.string().max(254).refine((value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'Проверьте адрес электронной почты'),
  website: z.string().max(2048),
  unitPrice: numericOptional('цена'),
  minimumOrderQuantity: numericOptional('минимальный заказ', true, 1),
  deliveryCost: numericOptional('доставка'),
  deliveryDays: numericOptional('срок доставки', true),
  paymentType: z.enum(['prepaid', 'partial_prepay', 'on_delivery', 'deferred', 'custom']),
  paymentTerms: z.string().max(2000),
  comments: z.string().max(4000),
  risks: z.string().max(4000),
});
type SupplierFormValues = z.infer<typeof supplierSchema>;

const emptyProject: ProjectFormValues = { title: '', subject: '', notes: '' };
const emptySupplier: SupplierFormValues = {
  name: '', contactName: '', phone: '', email: '', website: '', unitPrice: '',
  minimumOrderQuantity: '', deliveryCost: '', deliveryDays: '', paymentType: 'prepaid',
  paymentTerms: '', comments: '', risks: '',
};
const errorText = (error: unknown) => error instanceof Error
  ? error.message
  : 'Не удалось выполнить запрос. Проверьте соединение и попробуйте ещё раз.';
const num = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('ru-RU');
const money = (value: number | null) => value === null ? 'Нет данных' : `${num.format(value)} ₽`;
const amount = (value: number | null) => value === null ? 'Нет данных' : whole.format(value);

function ProjectForm({ initial, pending, saveError, onClose, onSubmit }: {
  initial: ProjectFormValues;
  pending: boolean;
  saveError: string;
  onClose: () => void;
  onSubmit: (value: ProjectFormValues) => void;
}) {
  const form = useForm<ProjectFormValues>({ resolver: zodResolver(projectSchema), defaultValues: initial });
  return <div className="sc-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}>
    <section className="sc-dialog" role="dialog" aria-modal="true" aria-labelledby="sc-project-dialog-title">
      <header className="sc-dialog-head"><div><span className="sc-eyebrow">{initial.title ? 'ПАРАМЕТРЫ ПРОЕКТА' : 'НОВОЕ СРАВНЕНИЕ'}</span><h2 id="sc-project-dialog-title">{initial.title ? 'Изменить проект' : 'Создать проект'}</h2></div>
        <button type="button" className="sc-icon-button" onClick={onClose} disabled={pending} aria-label="Закрыть"><X size={18} /></button>
      </header>
      <Form {...form}><form className="sc-form" onSubmit={form.handleSubmit(onSubmit)}>
        <FormField control={form.control} name="title" render={({ field }) => <FormItem className="sc-field sc-wide"><FormLabel>Название проекта <i>*</i></FormLabel><FormControl><Input {...field} maxLength={200} autoFocus placeholder="Например, поставка упаковки на Q3" /></FormControl><FormMessage /></FormItem>} />
        <FormField control={form.control} name="subject" render={({ field }) => <FormItem className="sc-field sc-wide"><FormLabel>Предмет закупки</FormLabel><FormControl><Input {...field} maxLength={500} placeholder="Что именно закупаете" /></FormControl><FormMessage /></FormItem>} />
        <FormField control={form.control} name="notes" render={({ field }) => <FormItem className="sc-field sc-wide"><FormLabel>Заметки</FormLabel><FormControl><Textarea {...field} maxLength={4000} rows={4} placeholder="Требования, контекст или детали запроса" /></FormControl><FormMessage /></FormItem>} />
        {saveError && <p className="sc-form-error" role="alert"><AlertTriangle size={14} />{saveError}</p>}
        <footer className="sc-form-actions"><Button type="button" variant="outline" onClick={onClose} disabled={pending}>Отмена</Button><Button type="submit" className="sc-primary-button" disabled={pending}>{pending ? <><LoaderCircle className="sc-spin" size={15} />Сохраняем…</> : <><Check size={15} />Сохранить проект</>}</Button></footer>
      </form></Form>
    </section>
  </div>;
}

function SupplierForm({ initial, pending, saveError, onClose, onSubmit }: {
  initial: SupplierFormValues;
  pending: boolean;
  saveError: string;
  onClose: () => void;
  onSubmit: (value: SupplierFormValues) => void;
}) {
  const form = useForm<SupplierFormValues>({ resolver: zodResolver(supplierSchema), defaultValues: initial });
  const textField = (name: keyof SupplierFormValues, label: string, placeholder = '', type = 'text') => (
    <FormField key={name} control={form.control} name={name} render={({ field }) => <FormItem className="sc-field">
      <FormLabel>{label}</FormLabel><FormControl><Input {...field} type={type} maxLength={name === 'website' ? 2048 : 300} placeholder={placeholder} /></FormControl><FormMessage />
    </FormItem>} />
  );
  const numericField = (name: 'unitPrice' | 'minimumOrderQuantity' | 'deliveryCost' | 'deliveryDays', label: string, hint: string, step: string) => (
    <FormField key={name} control={form.control} name={name} render={({ field }) => <FormItem className="sc-field">
      <FormLabel>{label}</FormLabel><FormControl><Input {...field} type="number" min={name === 'minimumOrderQuantity' ? 1 : 0} step={step} inputMode={step === '1' ? 'numeric' : 'decimal'} placeholder={hint} /></FormControl><FormMessage />
    </FormItem>} />
  );
  return <div className="sc-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}>
    <section className="sc-dialog sc-supplier-dialog" role="dialog" aria-modal="true" aria-labelledby="sc-supplier-dialog-title">
      <header className="sc-dialog-head"><div><span className="sc-eyebrow">{initial.name ? 'КАРТОЧКА ПОСТАВЩИКА' : 'НОВОЕ ПРЕДЛОЖЕНИЕ'}</span><h2 id="sc-supplier-dialog-title">{initial.name ? 'Изменить поставщика' : 'Добавить поставщика'}</h2><p>Частичные данные можно сохранить и дополнить позже.</p></div>
        <button type="button" className="sc-icon-button" onClick={onClose} disabled={pending} aria-label="Закрыть"><X size={18} /></button>
      </header>
      <Form {...form}><form className="sc-form sc-supplier-form" onSubmit={form.handleSubmit(onSubmit)}>
        <div className="sc-form-section-title">Поставщик и связь</div>
        {textField('name', 'Название поставщика *', 'Название компании')}
        {textField('contactName', 'Контактное лицо', 'Имя и должность')}
        {textField('phone', 'Телефон', '+7')}
        {textField('email', 'Электронная почта', 'name@company.ru', 'email')}
        {textField('website', 'Сайт', 'https://…', 'url')}
        <div className="sc-form-section-title sc-wide">Цена и логистика</div>
        {numericField('unitPrice', 'Цена за единицу, ₽', 'Не указана', '0.01')}
        {numericField('minimumOrderQuantity', 'Минимальный заказ, ед.', 'Не указан', '1')}
        {numericField('deliveryCost', 'Доставка, ₽ / заказ', 'Не указана', '0.01')}
        {numericField('deliveryDays', 'Срок доставки, дней', 'Не указан', '1')}
        <FormField control={form.control} name="paymentType" render={({ field }) => <FormItem className="sc-field sc-wide"><FormLabel>Тип оплаты</FormLabel><FormControl>
          <select {...field} className="sc-native-select" aria-label="Тип оплаты">
            {Object.entries(paymentTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </FormControl><FormMessage /></FormItem>} />
        <FormField control={form.control} name="paymentTerms" render={({ field }) => <FormItem className="sc-field sc-wide"><FormLabel>Подробности условий оплаты</FormLabel><FormControl><Textarea {...field} maxLength={2000} rows={2} placeholder="Аванс, сроки, документы и прочие условия" /></FormControl><FormMessage /></FormItem>} />
        <div className="sc-form-section-title sc-wide">Контекст предложения</div>
        <FormField control={form.control} name="comments" render={({ field }) => <FormItem className="sc-field sc-wide"><FormLabel>Комментарии</FormLabel><FormControl><Textarea {...field} maxLength={4000} rows={3} placeholder="Что важно учесть в предложении" /></FormControl><FormMessage /></FormItem>} />
        <FormField control={form.control} name="risks" render={({ field }) => <FormItem className="sc-field sc-wide"><FormLabel>Риски и вопросы для проверки</FormLabel><FormControl><Textarea {...field} maxLength={4000} rows={3} placeholder="Например, не подтверждён срок или спецификация" /></FormControl><FormMessage /></FormItem>} />
        {saveError && <p className="sc-form-error sc-wide" role="alert"><AlertTriangle size={14} />{saveError}</p>}
        <footer className="sc-form-actions sc-wide"><Button type="button" variant="outline" onClick={onClose} disabled={pending}>Отмена</Button><Button type="submit" className="sc-primary-button" disabled={pending}>{pending ? <><LoaderCircle className="sc-spin" size={15} />Сохраняем…</> : <><Check size={15} />Сохранить поставщика</>}</Button></footer>
      </form></Form>
    </section>
  </div>;
}

function supplierFormValues(supplier?: SupplierComparisonSupplier): SupplierFormValues {
  if (!supplier) return emptySupplier;
  return {
    name: supplier.name, contactName: supplier.contactName, phone: supplier.phone, email: supplier.email, website: supplier.website,
    unitPrice: supplier.unitPrice === null ? '' : String(supplier.unitPrice),
    minimumOrderQuantity: supplier.minimumOrderQuantity === null ? '' : String(supplier.minimumOrderQuantity),
    deliveryCost: supplier.deliveryCost === null ? '' : String(supplier.deliveryCost),
    deliveryDays: supplier.deliveryDays === null ? '' : String(supplier.deliveryDays),
    paymentType: supplier.paymentType, paymentTerms: supplier.paymentTerms, comments: supplier.comments, risks: supplier.risks,
  };
}

function supplierInput(values: SupplierFormValues): SupplierComparisonSupplierInput {
  const optionalNumber = (value: string) => value.trim() ? Number(value) : null;
  return {
    ...values,
    name: values.name.trim(),
    contactName: values.contactName.trim(),
    phone: values.phone.trim(),
    email: values.email.trim(),
    website: values.website.trim(),
    unitPrice: optionalNumber(values.unitPrice),
    minimumOrderQuantity: optionalNumber(values.minimumOrderQuantity),
    deliveryCost: optionalNumber(values.deliveryCost),
    deliveryDays: optionalNumber(values.deliveryDays),
    paymentTerms: values.paymentTerms.trim(),
    comments: values.comments.trim(),
    risks: values.risks.trim(),
  };
}

function ProjectSkeleton() {
  return <div className="sc-loading" role="status" aria-label="Загружаем проекты"><div className="sc-loading-head"><i /><i /><i /></div><div className="sc-loading-block" /><div className="sc-loading-block" /></div>;
}

export default function SupplierComparisonPage() {
  const queryClient = useQueryClient();
  const projectsQuery = useGetSupplierComparisonProjects();
  const createProject = useCreateSupplierComparisonProject();
  const updateProject = useUpdateSupplierComparisonProject();
  const deleteProject = useDeleteSupplierComparisonProject();
  const createSupplier = useCreateSupplierComparisonSupplier();
  const updateSupplier = useUpdateSupplierComparisonSupplier();
  const deleteSupplier = useDeleteSupplierComparisonSupplier();
  const [selectedId, setSelectedId] = useState('');
  const [projectForm, setProjectForm] = useState<ProjectFormValues | null>(null);
  const [editingProjectId, setEditingProjectId] = useState('');
  const [supplierForm, setSupplierForm] = useState<SupplierFormValues | null>(null);
  const [editingSupplier, setEditingSupplier] = useState<SupplierComparisonSupplier | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [pdfPending, setPdfPending] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const projects = projectsQuery.data?.projects ?? [];

  useEffect(() => {
    if (projects.length && !projects.some((project) => project.id === selectedId)) setSelectedId(projects[0]!.id);
    if (!projects.length && selectedId) setSelectedId('');
  }, [projects, selectedId]);
  const project = projects.find((item) => item.id === selectedId);
  const suppliers = project?.suppliers ?? [];
  const leaders = useMemo(() => getSupplierComparisonLeaders(suppliers), [suppliers]);
  const mutationsPending = createProject.isPending || updateProject.isPending || deleteProject.isPending || createSupplier.isPending || updateSupplier.isPending || deleteSupplier.isPending;
  const invalidate = () => queryClient.invalidateQueries({ queryKey: getGetSupplierComparisonProjectsQueryKey() });
  const clearMessages = () => { setFeedback(''); setError(''); };

  const saveProject = (values: ProjectFormValues) => {
    clearMessages();
    const data: SupplierComparisonProjectInput = { title: values.title.trim(), subject: values.subject.trim(), notes: values.notes.trim() };
    const success = (saved: SupplierComparisonProject, text: string) => {
      void invalidate(); setSelectedId(saved.id); setProjectForm(null); setEditingProjectId(''); setFeedback(text);
    };
    const fail = (reason: unknown) => setError(errorText(reason));
    if (editingProjectId) updateProject.mutate({ projectId: editingProjectId, data }, { onSuccess: (saved) => success(saved, 'Изменения проекта сохранены.'), onError: fail });
    else createProject.mutate({ data }, { onSuccess: (saved) => success(saved, 'Проект создан.'), onError: fail });
  };
  const removeProject = () => {
    if (!project || !window.confirm(`Удалить проект «${project.title}» вместе со всеми поставщиками? Это действие нельзя отменить.`)) return;
    clearMessages();
    deleteProject.mutate({ projectId: project.id }, {
      onSuccess: () => { void invalidate(); setSelectedId(''); setFeedback('Проект удалён.'); },
      onError: (reason) => setError(errorText(reason)),
    });
  };
  const saveSupplier = (values: SupplierFormValues) => {
    if (!project) return;
    clearMessages();
    const data = supplierInput(values);
    const close = (text: string) => { void invalidate(); setSupplierForm(null); setEditingSupplier(null); setFeedback(text); };
    const fail = (reason: unknown) => setError(errorText(reason));
    if (editingSupplier) updateSupplier.mutate({ projectId: project.id, supplierId: editingSupplier.id, data }, { onSuccess: () => close('Изменения поставщика сохранены.'), onError: fail });
    else createSupplier.mutate({ projectId: project.id, data }, { onSuccess: () => close('Поставщик добавлен.'), onError: fail });
  };
  const removeSupplier = (supplier: SupplierComparisonSupplier) => {
    if (!project || !window.confirm(`Удалить поставщика «${supplier.name}»? Это действие нельзя отменить.`)) return;
    clearMessages();
    deleteSupplier.mutate({ projectId: project.id, supplierId: supplier.id }, {
      onSuccess: () => { void invalidate(); setFeedback(`Поставщик «${supplier.name}» удалён.`); },
      onError: (reason) => setError(errorText(reason)),
    });
  };
  const openProjectForm = (current?: SupplierComparisonProject) => {
    clearMessages();
    setEditingProjectId(current?.id ?? '');
    setProjectForm(current ? { title: current.title, subject: current.subject, notes: current.notes } : emptyProject);
  };
  const openSupplierForm = (current?: SupplierComparisonSupplier) => {
    clearMessages();
    setEditingSupplier(current ?? null);
    setSupplierForm(supplierFormValues(current));
  };
  const downloadPdf = async () => {
    if (!project || pdfPending) return;
    setPdfError(''); setPdfPending(true);
    try {
      const slug = project.title.toLocaleLowerCase('ru').replace(/[^a-zа-я0-9]+/gi, '-').replace(/^-|-$/g, '') || 'sravnenie';
      await downloadSupplierComparisonPdf(project, `dealpilot-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch {
      setPdfError('Не удалось сформировать PDF. Повторите попытку.');
    } finally { setPdfPending(false); }
  };

  if (projectsQuery.isLoading) return <div className="supplier-comparison-page page-enter"><ProjectSkeleton /></div>;
  if (projectsQuery.isError) return <div className="supplier-comparison-page page-enter"><section className="sc-state sc-error-state" role="alert"><span className="sc-state-icon"><AlertTriangle size={20} /></span><h1>Не удалось загрузить сравнения</h1><p>Проверьте соединение и повторите попытку. Данные в проекте не изменены.</p><Button className="sc-primary-button" onClick={() => void projectsQuery.refetch()}>Повторить загрузку</Button></section></div>;

  return <div className="supplier-comparison-page page-enter">
    <header className="sc-page-heading">
      <div><div className="overline"><span className="overline-mark" /> СРАВНЕНИЕ БЕЗ СВОДНОГО БАЛЛА</div><h1 className="page-title font-display">Поставщики<span className="title-period">.</span></h1><p className="page-subtitle">Сопоставьте коммерческие предложения по отдельным условиям — цена, логистика и оплата остаются самостоятельными критериями.</p></div>
      <div className="sc-heading-stamp"><Scale size={18} /><span>РЕШЕНИЕ<br />ЗА ВАМИ</span></div>
    </header>

    {feedback && <div className="sc-feedback" role="status"><Check size={15} />{feedback}<button type="button" onClick={() => setFeedback('')} aria-label="Скрыть сообщение"><X size={14} /></button></div>}
    {error && <div className="sc-feedback sc-feedback-error" role="alert"><AlertTriangle size={15} />{error}<button type="button" onClick={() => setError('')} aria-label="Скрыть ошибку"><X size={14} /></button></div>}
    {mutationsPending && <div className="sc-saving" role="status"><LoaderCircle className="sc-spin" size={14} />Сохраняем изменения…</div>}

    {!projects.length ? <section className="sc-empty-project">
      <div className="sc-empty-orbit"><FilePlus2 size={23} /></div><span className="sc-eyebrow">ПРОЕКТЫ СРАВНЕНИЯ</span>
      <h2>Соберите предложения в одном месте</h2><p>Создайте проект, добавьте поставщиков и сравните их фактические условия. Пустые значения останутся «Нет данных» — без догадок и скрытых оценок.</p>
      <Button className="sc-primary-button" onClick={() => openProjectForm()}><Plus size={16} />Создать проект</Button>
    </section> : <>
      <section className="sc-project-bar">
        <div className="sc-project-select-wrap"><label htmlFor="sc-project-select">Активный проект</label><select id="sc-project-select" aria-label="Выбрать проект" value={selectedId} onChange={(event) => { setSelectedId(event.target.value); clearMessages(); }}>
          {projects.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></div>
        <div className="sc-project-actions"><Button variant="outline" onClick={() => openProjectForm()}><Plus size={15} />Новый проект</Button>
          {project && <><Button variant="outline" onClick={() => openProjectForm(project)} aria-label="Редактировать проект"><Pencil size={14} /><span className="sc-action-text">Изменить</span></Button><Button variant="outline" className="sc-delete-button" onClick={removeProject} disabled={deleteProject.isPending} aria-label="Удалить проект"><Trash2 size={14} /><span className="sc-action-text">Удалить</span></Button></>}
        </div>
      </section>
      {project && <>
        <section className="sc-project-context">
          <div className="sc-context-copy"><span className="sc-eyebrow">ПРЕДМЕТ ЗАКУПКИ</span><h2>{project.subject || 'Предмет не указан'}</h2>{project.notes && <p>{project.notes}</p>}</div>
          <div className="sc-context-count"><strong>{suppliers.length.toString().padStart(2, '0')}</strong><span>ПОСТАВЩИКОВ</span></div>
        </section>
        <section className="sc-method-note" aria-label="Как рассчитываются показатели">
          <div className="sc-method-icon"><Scale size={17} /></div><div><strong>Полная стоимость = цена за единицу × MOQ + доставка</strong><p>Итоги рассчитаны для минимального объёма каждого поставщика; они могут соответствовать разному количеству единиц. Неизвестное слагаемое означает «Нет данных».</p></div>
        </section>
        <section className="sc-leader-strip" aria-label="Независимые лидеры">
          <div className="sc-leader-intro"><span className="sc-eyebrow">ОТДЕЛЬНЫЕ КРИТЕРИИ</span><strong>Лидеры сравнения</strong><small>Без объединения в общий балл</small></div>
          <Leader label="Низкая полная стоимость" icon={<ArrowDown size={15} />} names={suppliers.filter((supplier) => leaders.lowestCost.includes(supplier.id)).map((supplier) => supplier.name)} />
          <Leader label="Быстрая доставка" icon={<Truck size={15} />} names={suppliers.filter((supplier) => leaders.fastestDelivery.includes(supplier.id)).map((supplier) => supplier.name)} />
          <Leader label="Тип оплаты" icon={<Clock3 size={15} />} names={suppliers.filter((supplier) => leaders.bestPaymentTerms.includes(supplier.id)).map((supplier) => supplier.name)} />
        </section>
        <section className="sc-comparison-panel">
          <header className="sc-comparison-head"><div><span className="sc-eyebrow">СРАВНИТЕЛЬНАЯ ТАБЛИЦА</span><h2>Предложения поставщиков</h2></div>
            <div className="sc-comparison-tools"><span>{suppliers.length} {suppliers.length === 1 ? 'предложение' : 'предложений'}</span><Button variant="outline" onClick={() => void downloadPdf()} disabled={pdfPending}><Download size={15} />{pdfPending ? 'Формируем PDF…' : 'Скачать PDF'}</Button><Button className="sc-primary-button" onClick={() => openSupplierForm()}><Plus size={15} />Добавить</Button></div>
          </header>
          {pdfError && <div className="sc-feedback sc-feedback-error" role="alert">{pdfError}</div>}
          {suppliers.length === 0 ? <div className="sc-empty-suppliers"><span className="sc-state-icon"><Truck size={19} /></span><h3>Пока нет предложений</h3><p>Добавьте первого поставщика. Можно начать с неполной карточки и заполнить остальные условия позже.</p><Button className="sc-primary-button" onClick={() => openSupplierForm()}><Plus size={15} />Добавить поставщика</Button></div> : <>
            <div className="sc-table-wrap" role="region" aria-label="Сравнение поставщиков с горизонтальной прокруткой" tabIndex={0}>
              <table className="sc-table"><thead><tr><th scope="col">Критерий</th>{suppliers.map((item) => <th scope="col" key={item.id}><span className="sc-supplier-heading">{item.name}</span><span className="sc-supplier-contact">{item.contactName || 'Контакт не указан'}</span><span className="sc-table-actions"><button type="button" onClick={() => openSupplierForm(item)} aria-label={`Редактировать ${item.name}`}><Pencil size={13} />Изменить</button><button type="button" onClick={() => removeSupplier(item)} disabled={deleteSupplier.isPending} aria-label={`Удалить ${item.name}`}><Trash2 size={13} />Удалить</button></span></th>)}</tr></thead>
                <tbody>
                  <ComparisonRow label="Контакты" suppliers={suppliers} render={(item) => <ContactBlock supplier={item} />} />
                  <ComparisonRow label="Цена за единицу" suppliers={suppliers} render={(item) => money(item.unitPrice)} />
                  <ComparisonRow label="Минимальный заказ" suppliers={suppliers} render={(item) => item.minimumOrderQuantity === null ? 'Нет данных' : `${amount(item.minimumOrderQuantity)} ед.`} />
                  <ComparisonRow label="Стоимость доставки" suppliers={suppliers} render={(item) => money(item.deliveryCost)} />
                  <ComparisonRow label="Срок доставки" suppliers={suppliers} leaderIds={leaders.fastestDelivery} render={(item) => item.deliveryDays === null ? 'Нет данных' : `${item.deliveryDays} дн.`} />
                  <ComparisonRow label="Полная стоимость по MOQ" suppliers={suppliers} leaderIds={leaders.lowestCost} strong render={(item) => formatRublesFromKopecks(calculateSupplierTotalCostKopecks(item))} />
                  <ComparisonRow label="Условия оплаты" suppliers={suppliers} leaderIds={leaders.bestPaymentTerms} render={(item) => <><span>{paymentTypeLabels[item.paymentType] || 'Нет данных'}</span>{item.paymentTerms && <small className="sc-cell-detail">{item.paymentTerms}</small>}</>} />
                  <ComparisonRow label="Комментарии" suppliers={suppliers} render={(item) => item.comments || 'Нет данных'} />
                  <ComparisonRow label="Риски" suppliers={suppliers} render={(item) => item.risks || 'Нет данных'} />
                </tbody>
              </table>
            </div>
            <div className="sc-supplier-cards">{suppliers.map((item) => <SupplierCard key={item.id} supplier={item} leaders={leaders} onEdit={() => openSupplierForm(item)} onDelete={() => removeSupplier(item)} deleting={deleteSupplier.isPending} />)}</div>
            <footer className="sc-table-foot"><span>Нет данных — значение не указано в предложении, а не нулевое значение.</span><span className="sc-note-mark"><i />Сохранено в рабочем пространстве</span></footer>
          </>}
        </section>
        <p className="sc-payment-note"><strong>Сравнение типа оплаты — простое предпочтение по типу,</strong> а не оценка полного договора. {paymentComparisonNote}</p>
      </>}
    </>}

    {projectForm && <ProjectForm initial={projectForm} pending={createProject.isPending || updateProject.isPending} saveError={error} onClose={() => { setProjectForm(null); setEditingProjectId(''); }} onSubmit={saveProject} />}
    {supplierForm && <SupplierForm initial={supplierForm} pending={createSupplier.isPending || updateSupplier.isPending} saveError={error} onClose={() => { setSupplierForm(null); setEditingSupplier(null); }} onSubmit={saveSupplier} />}
  </div>;
}

function Leader({ label, icon, names }: { label: string; icon: ReactNode; names: string[] }) {
  return <div className="sc-leader"><span className="sc-leader-icon">{icon}</span><div><small>{label}</small><strong>{names.length ? names.join(', ') : 'Нет данных'}</strong></div></div>;
}

function ContactBlock({ supplier }: { supplier: SupplierComparisonSupplier }) {
  const contacts = [supplier.phone, supplier.email, supplier.website].filter(Boolean);
  return <div className="sc-contact-block"><strong>{supplier.contactName || 'Нет данных'}</strong>{contacts.length ? contacts.map((value) => <span key={value}>{value}</span>) : <span>Нет контактов</span>}</div>;
}

function ComparisonRow({ label, suppliers, render, leaderIds = [], strong = false }: {
  label: string;
  suppliers: SupplierComparisonSupplier[];
  render: (supplier: SupplierComparisonSupplier) => ReactNode;
  leaderIds?: string[];
  strong?: boolean;
}) {
  return <tr><th scope="row">{label}</th>{suppliers.map((supplier) => <td key={supplier.id} className={`${strong ? 'sc-cost-cell' : ''} ${leaderIds.includes(supplier.id) ? 'sc-leader-cell' : ''}`}>{leaderIds.includes(supplier.id) && <span className="sc-best-label">ЛИДЕР</span>}{render(supplier)}</td>)}</tr>;
}

function SupplierCard({ supplier, leaders, onEdit, onDelete, deleting }: {
  supplier: SupplierComparisonSupplier;
  leaders: ReturnType<typeof getSupplierComparisonLeaders>;
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  const costLeader = leaders.lowestCost.includes(supplier.id);
  const deliveryLeader = leaders.fastestDelivery.includes(supplier.id);
  const paymentLeader = leaders.bestPaymentTerms.includes(supplier.id);
  return <article className="sc-mobile-card">
    <header><div><span className="sc-eyebrow">ПОСТАВЩИК</span><h3>{supplier.name}</h3><span className="sc-mobile-contact">{supplier.contactName || 'Контакт не указан'}</span></div>
      <div className="sc-card-actions"><button type="button" onClick={onEdit} aria-label={`Редактировать ${supplier.name}`}><Pencil size={14} /></button><button type="button" onClick={onDelete} disabled={deleting} aria-label={`Удалить ${supplier.name}`}><Trash2 size={14} /></button></div></header>
    <div className="sc-mobile-metrics">
      <div className={costLeader ? 'is-leader' : ''}><span>Полная стоимость / MOQ</span><strong>{formatRublesFromKopecks(calculateSupplierTotalCostKopecks(supplier))}</strong>{costLeader && <small>Лидер по стоимости</small>}</div>
      <div className={deliveryLeader ? 'is-leader' : ''}><span>Доставка</span><strong>{supplier.deliveryDays === null ? 'Нет данных' : `${supplier.deliveryDays} дн.`}</strong>{deliveryLeader && <small>Самый быстрый срок</small>}</div>
      <div className={paymentLeader ? 'is-leader' : ''}><span>Тип оплаты</span><strong>{paymentTypeLabels[supplier.paymentType] || 'Нет данных'}</strong>{paymentLeader && <small>Предпочтительный тип</small>}</div>
      <div><span>Цена за единицу</span><strong>{money(supplier.unitPrice)}</strong></div>
      <div><span>Минимальный заказ</span><strong>{supplier.minimumOrderQuantity === null ? 'Нет данных' : `${amount(supplier.minimumOrderQuantity)} ед.`}</strong></div>
      <div><span>Доставка, ₽ / заказ</span><strong>{money(supplier.deliveryCost)}</strong></div>
    </div>
    {(supplier.paymentTerms || supplier.comments || supplier.risks) && <div className="sc-card-notes">{supplier.paymentTerms && <p><b>Условия оплаты</b>{supplier.paymentTerms}</p>}{supplier.comments && <p><b>Комментарии</b>{supplier.comments}</p>}{supplier.risks && <p className="sc-risk-copy"><b>Риски</b>{supplier.risks}</p>}</div>}
    <ContactBlock supplier={supplier} />
  </article>;
}
