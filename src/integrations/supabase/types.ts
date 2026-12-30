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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admin_allowlist: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_type: string
          actor_user_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_type?: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_type?: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: []
      }
      commerce_settings: {
        Row: {
          id: string
          sales_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          id?: string
          sales_enabled?: boolean
        }
        Update: {
          id?: string
          sales_enabled?: boolean
        }
        Relationships: []
      }
      customers: {
        Row: {
          created_at: string
          email: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      download_links: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          last_sent_at: string | null
          order_id: string
          revoked_at: string | null
          token_hash: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          last_sent_at?: string | null
          order_id: string
          revoked_at?: string | null
          token_hash: string
          version_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          last_sent_at?: string | null
          order_id?: string
          revoked_at?: string | null
          token_hash?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "download_links_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "download_links_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          amount_cents: number
          checkout_attempt: number
          created_at: string
          currency: string
          customer_id: string
          id: string
          mp_payment_id: string | null
          mp_preference_id: string | null
          order_access_token_hash: string
          paid_at: string | null
          product_id: string
          product_name_snapshot: string
          status: Database["public"]["Enums"]["order_status"]
          status_detail: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          checkout_attempt?: number
          created_at?: string
          currency: string
          customer_id: string
          id?: string
          mp_payment_id?: string | null
          mp_preference_id?: string | null
          order_access_token_hash: string
          paid_at?: string | null
          product_id: string
          product_name_snapshot: string
          status?: Database["public"]["Enums"]["order_status"]
          status_detail?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          checkout_attempt?: number
          created_at?: string
          currency?: string
          customer_id?: string
          id?: string
          mp_payment_id?: string | null
          mp_preference_id?: string | null
          order_access_token_hash?: string
          paid_at?: string | null
          product_id?: string
          product_name_snapshot?: string
          status?: Database["public"]["Enums"]["order_status"]
          status_detail?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          error_message: string | null
          event_key: string
          id: string
          mp_payment_id: string | null
          order_id: string | null
          processed_at: string | null
          processing_status: string
          received_at: string
          status: string | null
        }
        ComputedFields: never
        Insert: {
          error_message?: string | null
          event_key: string
          id?: string
          mp_payment_id?: string | null
          order_id?: string | null
          processed_at?: string | null
          processing_status?: string
          received_at?: string
          status?: string | null
        }
        Update: {
          error_message?: string | null
          event_key?: string
          id?: string
          mp_payment_id?: string | null
          order_id?: string | null
          processed_at?: string | null
          processing_status?: string
          received_at?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      product_versions: {
        Row: {
          created_at: string
          created_by: string | null
          file_name: string
          file_size_bytes: number
          id: string
          product_id: string
          published_at: string | null
          release_notes: string
          sha256: string | null
          status: Database["public"]["Enums"]["version_status"]
          storage_path: string
          version: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          file_name: string
          file_size_bytes: number
          id?: string
          product_id: string
          published_at?: string | null
          release_notes?: string
          sha256?: string | null
          status?: Database["public"]["Enums"]["version_status"]
          storage_path: string
          version: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          file_name?: string
          file_size_bytes?: number
          id?: string
          product_id?: string
          published_at?: string | null
          release_notes?: string
          sha256?: string | null
          status?: Database["public"]["Enums"]["version_status"]
          storage_path?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_versions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          created_at: string
          currency: string
          current_version_id: string | null
          description: string
          id: string
          name: string
          price_cents: number | null
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          currency?: string
          current_version_id?: string | null
          description?: string
          id?: string
          name: string
          price_cents?: number | null
          slug: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          currency?: string
          current_version_id?: string | null
          description?: string
          id?: string
          name?: string
          price_cents?: number | null
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_current_version_id_fkey"
            columns: ["current_version_id"]
            isOneToOne: false
            referencedRelation: "product_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_config: {
        Row: {
          active: boolean
          apk_path: string | null
          file_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          apk_path?: string | null
          file_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          apk_path?: string | null
          file_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      trial_leads: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_verified_payment: {
        Args: {
          _amount: number
          _currency: string
          _live: boolean
          _order_id: string
          _payment_id: string
          _status: string
        }
        Returns: string
      }
      get_admin_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      issue_private_download: {
        Args: { _order_id: string; _renew?: boolean; _token_hash: string }
        Returns: string
      }
      publish_product_version: {
        Args: { _version_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin"
      order_status:
        | "pending"
        | "approved"
        | "rejected"
        | "cancelled"
        | "refunded"
        | "chargeback"
      version_status: "draft" | "published" | "archived"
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
    Enums: {
      app_role: ["admin"],
      order_status: [
        "pending",
        "approved",
        "rejected",
        "cancelled",
        "refunded",
        "chargeback",
      ],
      version_status: ["draft", "published", "archived"],
    },
  },
} as const
