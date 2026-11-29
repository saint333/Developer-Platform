import type { Meta, StoryObj } from "@storybook/react-vite";

import { FormField } from "../composed/form-field";
import { Checkbox } from "./checkbox";
import { Input } from "./input";
import { Label } from "./label";
import { RadioGroup, RadioGroupItem } from "./radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";
import { Switch } from "./switch";
import { Textarea } from "./textarea";

const meta = {
  title: "Primitives/Form controls",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const Fields: Story = {
  render: () => (
    <div className="flex max-w-md flex-col gap-5">
      <FormField id="name" label="Nombre" description="Como aparecerá en tu perfil." required>
        <Input placeholder="Ada Lovelace" />
      </FormField>
      <FormField id="email" label="Correo" error="Introduce un correo válido.">
        <Input type="email" defaultValue="no-es-un-correo" />
      </FormField>
      <FormField id="bio" label="Biografía" description="Máximo 280 caracteres.">
        <Textarea placeholder="Cuéntanos algo sobre ti" />
      </FormField>
      <FormField id="role" label="Rol">
        <Select defaultValue="admin">
          <SelectTrigger id="role">
            <SelectValue placeholder="Selecciona un rol" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="admin">Administrador</SelectItem>
            <SelectItem value="editor">Editor</SelectItem>
            <SelectItem value="viewer">Lector</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      <div className="flex items-center gap-2">
        <Checkbox id="terms" />
        <Label htmlFor="terms">Acepto los términos</Label>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="notifications" defaultChecked />
        <Label htmlFor="notifications">Notificaciones por correo</Label>
      </div>
      <RadioGroup defaultValue="monthly">
        <div className="flex items-center gap-2">
          <RadioGroupItem value="monthly" id="monthly" />
          <Label htmlFor="monthly">Mensual</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem value="annual" id="annual" />
          <Label htmlFor="annual">Anual</Label>
        </div>
      </RadioGroup>
    </div>
  ),
};

export const Invalid: Story = {
  render: () => (
    <div className="max-w-md">
      <FormField id="slug" label="Identificador" error="Este identificador ya existe." required>
        <Input defaultValue="mi-proyecto" />
      </FormField>
    </div>
  ),
};
