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
      admins: {
        Row: {
          user_id: string
        }
        ComputedFields: never
        Insert: {
          user_id: string
        }
        Update: {
          user_id?: string
        }
        Relationships: []
      }
      ai_runs: {
        Row: {
          business_id: string | null
          cost_pkr: number | null
          created_at: string
          error: string | null
          id: string
          input_tokens: number | null
          output_tokens: number | null
          success: boolean
          workflow: string
        }
        ComputedFields: never
        Insert: {
          business_id?: string | null
          cost_pkr?: number | null
          created_at?: string
          error?: string | null
          id?: string
          input_tokens?: number | null
          output_tokens?: number | null
          success: boolean
          workflow: string
        }
        Update: {
          business_id?: string | null
          cost_pkr?: number | null
          created_at?: string
          error?: string | null
          id?: string
          input_tokens?: number | null
          output_tokens?: number | null
          success?: boolean
          workflow?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_runs_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_accounts: {
        Row: {
          account_last4: string | null
          bank_name: string
          business_id: string
          created_at: string
          currency: string
          id: string
          nickname: string | null
        }
        ComputedFields: never
        Insert: {
          account_last4?: string | null
          bank_name: string
          business_id: string
          created_at?: string
          currency?: string
          id?: string
          nickname?: string | null
        }
        Update: {
          account_last4?: string | null
          bank_name?: string
          business_id?: string
          created_at?: string
          currency?: string
          id?: string
          nickname?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_accounts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      bills: {
        Row: {
          bill_date: string | null
          business_id: string
          category: string | null
          confidence: number | null
          created_at: string
          due_date: string | null
          duplicate_of: string | null
          file_path: string | null
          id: string
          invoice_no: string | null
          status: string
          tax: number | null
          total: number | null
          vendor: string | null
        }
        ComputedFields: never
        Insert: {
          bill_date?: string | null
          business_id: string
          category?: string | null
          confidence?: number | null
          created_at?: string
          due_date?: string | null
          duplicate_of?: string | null
          file_path?: string | null
          id?: string
          invoice_no?: string | null
          status?: string
          tax?: number | null
          total?: number | null
          vendor?: string | null
        }
        Update: {
          bill_date?: string | null
          business_id?: string
          category?: string | null
          confidence?: number | null
          created_at?: string
          due_date?: string | null
          duplicate_of?: string | null
          file_path?: string | null
          id?: string
          invoice_no?: string | null
          status?: string
          tax?: number | null
          total?: number | null
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bills_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_duplicate_of_fkey"
            columns: ["duplicate_of"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      businesses: {
        Row: {
          account_type: string
          allowance_day: number | null
          business_type: string | null
          cash_as_of: string | null
          cash_balance: number | null
          created_at: string
          forwarding_code: string | null
          id: string
          inbox_token: string
          income_sources: string[] | null
          month_usage: number
          monthly_budget: number | null
          name: string
          plan: string
          usage_month: string | null
        }
        ComputedFields: never
        Insert: {
          account_type: string
          allowance_day?: number | null
          business_type?: string | null
          cash_as_of?: string | null
          cash_balance?: number | null
          created_at?: string
          forwarding_code?: string | null
          id?: string
          inbox_token?: string
          income_sources?: string[] | null
          month_usage?: number
          monthly_budget?: number | null
          name: string
          plan?: string
          usage_month?: string | null
        }
        Update: {
          account_type?: string
          allowance_day?: number | null
          business_type?: string | null
          cash_as_of?: string | null
          cash_balance?: number | null
          created_at?: string
          forwarding_code?: string | null
          id?: string
          inbox_token?: string
          income_sources?: string[] | null
          month_usage?: number
          monthly_budget?: number | null
          name?: string
          plan?: string
          usage_month?: string | null
        }
        Relationships: []
      }
      digests: {
        Row: {
          body: string | null
          business_id: string
          created_at: string
          id: string
          period_start: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          business_id: string
          created_at?: string
          id?: string
          period_start?: string | null
        }
        Update: {
          body?: string | null
          business_id?: string
          created_at?: string
          id?: string
          period_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "digests_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          business_id: string
          id: string
          name: string
          saved: number
          target: number
          target_date: string | null
        }
        ComputedFields: never
        Insert: {
          business_id: string
          id?: string
          name: string
          saved?: number
          target: number
          target_date?: string | null
        }
        Update: {
          business_id?: string
          id?: string
          name?: string
          saved?: number
          target?: number
          target_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "goals_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          business_id: string
          created_at: string
          email: string
          id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          email: string
          id?: string
          role: string
        }
        Update: {
          business_id?: string
          created_at?: string
          email?: string
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "invites_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          business_id: string
          email: string | null
          role: string
          telegram_chat_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          email?: string | null
          role: string
          telegram_chat_id?: string | null
          user_id: string
        }
        Update: {
          business_id?: string
          email?: string | null
          role?: string
          telegram_chat_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "members_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          bank_emails: boolean
          export_excel: boolean
          id: string
          invite_roles: string[]
          label: string
          monthly_reads: number
          price_pkr: number | null
        }
        ComputedFields: never
        Insert: {
          bank_emails?: boolean
          export_excel?: boolean
          id: string
          invite_roles?: string[]
          label: string
          monthly_reads: number
          price_pkr?: number | null
        }
        Update: {
          bank_emails?: boolean
          export_excel?: boolean
          id?: string
          invite_roles?: string[]
          label?: string
          monthly_reads?: number
          price_pkr?: number | null
        }
        Relationships: []
      }
      statements: {
        Row: {
          account_last4: string | null
          bank_name: string | null
          business_id: string
          email_message_id: string | null
          file_path: string | null
          id: string
          period_end: string | null
          period_start: string | null
          received_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          account_last4?: string | null
          bank_name?: string | null
          business_id: string
          email_message_id?: string | null
          file_path?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          received_at?: string
          status?: string
        }
        Update: {
          account_last4?: string | null
          bank_name?: string | null
          business_id?: string
          email_message_id?: string | null
          file_path?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          received_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "statements_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      tax_exports: {
        Row: {
          business_id: string
          created_at: string
          id: string
          note: string | null
          sent_to: string | null
          tax_year: number
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          id?: string
          note?: string | null
          sent_to?: string | null
          tax_year: number
        }
        Update: {
          business_id?: string
          created_at?: string
          id?: string
          note?: string | null
          sent_to?: string | null
          tax_year?: number
        }
        Relationships: [
          {
            foreignKeyName: "tax_exports_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          account_last4: string | null
          amount: number
          bank_name: string | null
          bill_id: string | null
          business_id: string
          category: string | null
          confidence: number | null
          counterparty: string | null
          created_at: string
          description: string | null
          direction: string
          email_message_id: string | null
          id: string
          note: string | null
          source: string
          statement_id: string | null
          status: string
          tax_category: string | null
          tax_deducted: number
          txn_date: string
        }
        ComputedFields: never
        Insert: {
          account_last4?: string | null
          amount: number
          bank_name?: string | null
          bill_id?: string | null
          business_id: string
          category?: string | null
          confidence?: number | null
          counterparty?: string | null
          created_at?: string
          description?: string | null
          direction: string
          email_message_id?: string | null
          id?: string
          note?: string | null
          source: string
          statement_id?: string | null
          status?: string
          tax_category?: string | null
          tax_deducted?: number
          txn_date: string
        }
        Update: {
          account_last4?: string | null
          amount?: number
          bank_name?: string | null
          bill_id?: string | null
          business_id?: string
          category?: string | null
          confidence?: number | null
          counterparty?: string | null
          created_at?: string
          description?: string | null
          direction?: string
          email_message_id?: string | null
          id?: string
          note?: string | null
          source?: string
          statement_id?: string | null
          status?: string
          tax_category?: string | null
          tax_deducted?: number
          txn_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_statement_id_fkey"
            columns: ["statement_id"]
            isOneToOne: false
            referencedRelation: "statements"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invites: { Args: Record<PropertyKey, never>; Returns: undefined }
      admin_failed_runs: {
        Args: { p_limit?: number }
        Returns: {
          business_name: string
          error: string
          ran_at: string
          run_id: string
          workflow: string
        }[]
      }
      admin_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_type: string
          biz_id: string
          biz_name: string
          cost_pkr: number
          failed: number
          owner_email: string
          plan: string
          runs: number
          signed_up: string
          used_this_month: number
        }[]
      }
      create_business: {
        Args: {
          p_account_type: string
          p_business_type: string
          p_name: string
        }
        Returns: string
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_role: { Args: { b: string }; Returns: string }
      set_plan: {
        Args: { p_business: string; p_plan: string }
        Returns: undefined
      }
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
