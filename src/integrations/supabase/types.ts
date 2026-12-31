export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      customers: {
        Row: {
          workspace_id: string
          category: string
          created_at: string
          document: string | null
          email: string | null
          id: string
          name: string
          phone: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          workspace_id?: string
          category?: string
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          status?: string
        }
        Update: {
          workspace_id?: string
          category?: string
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          status?: string
        }
        Relationships: []
      }
      financial_schedules: {
        Row: {
          workspace_id: string
          amount: number
          created_at: string
          customer_id: string | null
          description: string
          due_date: string
          id: string
          status: string
          type: string
        }
        ComputedFields: never
        Insert: {
          workspace_id?: string
          amount?: number
          created_at?: string
          customer_id?: string | null
          description: string
          due_date: string
          id?: string
          status?: string
          type?: string
        }
        Update: {
          workspace_id?: string
          amount?: number
          created_at?: string
          customer_id?: string | null
          description?: string
          due_date?: string
          id?: string
          status?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_schedules_workspace_id_customer_id_fkey"
            columns: ["workspace_id","customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["workspace_id","id"]
          },
        ]
      }
      product_categories: {
        Row: {
          workspace_id: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          workspace_id?: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          workspace_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          workspace_id: string
          category: string | null
          created_at: string
          id: string
          name: string
          image_url: string | null
          image_path: string | null
          price: number
          sku: string
          status: string
          stock_quantity: number
          tags: string[]
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          workspace_id?: string
          category?: string | null
          created_at?: string
          id?: string
          name: string
          image_url?: string | null
          image_path?: string | null
          price?: number
          sku: string
          status?: string
          stock_quantity?: number
          tags?: string[]
          unit?: string
          updated_at?: string
        }
        Update: {
          workspace_id?: string
          category?: string | null
          created_at?: string
          id?: string
          name?: string
          image_url?: string | null
          image_path?: string | null
          price?: number
          sku?: string
          status?: string
          stock_quantity?: number
          tags?: string[]
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      sale_items: {
        Row: {
          workspace_id: string; id: string; sale_id: string; product_id: string | null; product_name: string; sku: string | null; quantity: number; unit_price: number }
        Insert: never
        Update: never
        Relationships: [{
          foreignKeyName: "sale_items_workspace_id_sale_id_fkey"
          columns: ["workspace_id","sale_id"]
          isOneToOne: false
          referencedRelation: "sales"
          referencedColumns: ["workspace_id","id"]
        }]
      }
      sales: {
        Row: {
          workspace_id: string
          created_at: string
          customer_id: string | null
          customer_name: string
          id: string
          status: string
          subtotal: number
          tax: number
          total: number
        }
        ComputedFields: never
        Insert: {
          workspace_id?: string
          created_at?: string
          customer_id?: string | null
          customer_name: string
          id?: string
          status?: string
          subtotal?: number
          tax?: number
          total?: number
        }
        Update: {
          workspace_id?: string
          created_at?: string
          customer_id?: string | null
          customer_name?: string
          id?: string
          status?: string
          subtotal?: number
          tax?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_workspace_id_customer_id_fkey"
            columns: ["workspace_id","customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["workspace_id","id"]
          },
        ]
      }
    }
    Views: {
      sales_daily_totals: {
        Row: {
          order_count: number | null
          sale_date: string | null
          total: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      erp_save_sale: { Args: { p_id: string | null; p_sale: Json }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
