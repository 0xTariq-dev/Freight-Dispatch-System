import { useState } from "react";
import { Layout } from "@/components/layout";
import {
  useListItems, getListItemsQueryKey,
  useCreateItem, useUpdateItem, useDeleteItem
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Search, Plus, MoreHorizontal, FileEdit, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, toAr } from "@/lib/format";

const formSchema = z.object({
  name: z.string().min(1, "الاسم مطلوب"),
  description: z.string().optional(),
  category: z.string().min(1, "الفئة مطلوبة"),
  unitPrice: z.coerce.number().min(0, "يجب أن يكون السعر موجباً"),
  unit: z.string().min(1, "الوحدة مطلوبة"),
  weight: z.coerce.number().optional(),
  dimensions: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

export default function Items() {
  const [search, setSearch] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: items, isLoading } = useListItems({ search }, {
    query: { queryKey: getListItemsQueryKey({ search }) }
  });

  const createMutation = useCreateItem();
  const updateMutation = useUpdateItem();
  const deleteMutation = useDeleteItem();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", description: "", category: "", unitPrice: 0, unit: "قطعة", weight: undefined, dimensions: "" }
  });

  const openCreateDialog = () => {
    setEditingId(null);
    form.reset({ name: "", description: "", category: "", unitPrice: 0, unit: "قطعة", weight: undefined, dimensions: "" });
    setIsDialogOpen(true);
  };

  const openEditDialog = (item: any) => {
    setEditingId(item.id);
    form.reset({
      name: item.name, description: item.description || "",
      category: item.category, unitPrice: item.unitPrice,
      unit: item.unit, weight: item.weight || undefined, dimensions: item.dimensions || "",
    });
    setIsDialogOpen(true);
  };

  const onSubmit = (values: FormValues) => {
    if (editingId) {
      updateMutation.mutate({ id: editingId, data: values }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
          setIsDialogOpen(false);
          toast({ title: "تم تحديث الصنف بنجاح" });
        }
      });
    } else {
      createMutation.mutate({ data: values as any }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
          setIsDialogOpen(false);
          toast({ title: "تم إنشاء الصنف بنجاح" });
        }
      });
    }
  };

  const handleDelete = (id: number) => {
    if (confirm("هل أنت متأكد من حذف هذا الصنف؟")) {
      deleteMutation.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
          toast({ title: "تم حذف الصنف بنجاح" });
        }
      });
    }
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">الأصناف</h1>
            <p className="text-muted-foreground mt-1">إدارة الأصناف والمنتجات القابلة للشحن.</p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={openCreateDialog}><Plus className="w-4 h-4 ml-2" /> صنف جديد</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>{editingId ? "تعديل الصنف" : "إنشاء صنف"}</DialogTitle>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField control={form.control} name="name" render={({ field }) => (
                    <FormItem><FormLabel>الاسم</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="category" render={({ field }) => (
                      <FormItem><FormLabel>الفئة</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="unit" render={({ field }) => (
                      <FormItem><FormLabel>الوحدة</FormLabel><FormControl><Input {...field} placeholder="مثال: قطعة، كجم، صندوق" /></FormControl><FormMessage /></FormItem>
                    )} />
                  </div>
                  <FormField control={form.control} name="unitPrice" render={({ field }) => (
                    <FormItem><FormLabel>سعر الوحدة (ج.م)</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="weight" render={({ field }) => (
                      <FormItem><FormLabel>الوزن (كجم)</FormLabel><FormControl><Input type="number" step="0.01" {...field} value={field.value || ""} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="dimensions" render={({ field }) => (
                      <FormItem><FormLabel>الأبعاد</FormLabel><FormControl><Input {...field} placeholder="طول×عرض×ارتفاع" /></FormControl><FormMessage /></FormItem>
                    )} />
                  </div>
                  <FormField control={form.control} name="description" render={({ field }) => (
                    <FormItem><FormLabel>الوصف</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <Button type="submit" className="w-full" disabled={createMutation.isPending || updateMutation.isPending}>
                    {editingId ? "حفظ التغييرات" : "إنشاء صنف"}
                  </Button>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <div className="relative">
              <Search className="absolute right-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="البحث في الأصناف..."
                className="pr-8 max-w-sm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : items?.length === 0 ? (
              <div className="text-center py-10">
                <p className="text-muted-foreground">لم يتم العثور على أصناف.</p>
              </div>
            ) : (
              <div className="relative w-full overflow-auto">
                <table className="w-full caption-bottom text-sm">
                  <thead className="[&_tr]:border-b">
                    <tr className="border-b transition-colors hover:bg-muted/50">
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">اسم الصنف</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">الفئة</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">السعر</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">تفاصيل</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="[&_tr:last-child]:border-0">
                    {items?.map((item) => (
                      <tr key={item.id} className="border-b transition-colors hover:bg-muted/50">
                        <td className="p-4 align-middle font-medium">{item.name}</td>
                        <td className="p-4 align-middle">{item.category}</td>
                        <td className="p-4 align-middle">{formatCurrency(item.unitPrice)} / {item.unit}</td>
                        <td className="p-4 align-middle text-muted-foreground text-xs">
                          {item.weight ? `${toAr(item.weight)}كجم` : ''}
                          {item.weight && item.dimensions ? ' • ' : ''}
                          {item.dimensions || ''}
                        </td>
                        <td className="p-4 align-middle text-left">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4" /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openEditDialog(item)}>
                                <FileEdit className="ml-2 h-4 w-4" /> تعديل
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleDelete(item.id)} className="text-destructive">
                                <Trash2 className="ml-2 h-4 w-4" /> حذف
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
