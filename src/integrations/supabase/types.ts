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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      call_activity: {
        Row: {
          action: string
          call_start: string
          call_type: string | null
          client_id: string | null
          client_name: string | null
          coach_id: string
          created_at: string
          event_id: string
          id: string
          new_start: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          call_start: string
          call_type?: string | null
          client_id?: string | null
          client_name?: string | null
          coach_id?: string
          created_at?: string
          event_id: string
          id?: string
          new_start?: string | null
        }
        Update: {
          action?: string
          call_start?: string
          call_type?: string | null
          client_id?: string | null
          client_name?: string | null
          coach_id?: string
          created_at?: string
          event_id?: string
          id?: string
          new_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "call_activity_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          attention_snooze_reason: string | null
          attention_snoozed_until: string | null
          coach_id: string
          created_at: string
          ehr_id: string | null
          full_name: string
          id: string
          is_unresponsive: boolean
          notes: string | null
          onboarding_sent_at: string | null
          phone: string | null
          stage: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attention_snooze_reason?: string | null
          attention_snoozed_until?: string | null
          coach_id?: string
          created_at?: string
          ehr_id?: string | null
          full_name: string
          id?: string
          is_unresponsive?: boolean
          notes?: string | null
          onboarding_sent_at?: string | null
          phone?: string | null
          stage?: string
          updated_at?: string
        }
        Update: {
          attention_snooze_reason?: string | null
          attention_snoozed_until?: string | null
          coach_id?: string
          created_at?: string
          ehr_id?: string | null
          full_name?: string
          id?: string
          is_unresponsive?: boolean
          notes?: string | null
          onboarding_sent_at?: string | null
          phone?: string | null
          stage?: string
          updated_at?: string
        }
        Relationships: []
      }
      coach_settings: {
        Row: {
          coach_first_name: string
          coach_name: string
          confirm_template: string | null
          created_at: string
          default_zoom_link: string | null
          message_templates: NonNullable<Json>
          onboarding_template: string | null
          reminder_template: string | null
          reschedule_template: string | null
          stretch_end_hour: number
          updated_at: string
          user_id: string
          work_end_hour: number
          work_start_hour: number
        }
        ComputedFields: never
        Insert: {
          coach_first_name?: string
          coach_name?: string
          confirm_template?: string | null
          created_at?: string
          default_zoom_link?: string | null
          message_templates?: NonNullable<Json>
          onboarding_template?: string | null
          reminder_template?: string | null
          reschedule_template?: string | null
          stretch_end_hour?: number
          updated_at?: string
          user_id: string
          work_end_hour?: number
          work_start_hour?: number
        }
        Update: {
          coach_first_name?: string
          coach_name?: string
          confirm_template?: string | null
          created_at?: string
          default_zoom_link?: string | null
          message_templates?: NonNullable<Json>
          onboarding_template?: string | null
          reminder_template?: string | null
          reschedule_template?: string | null
          stretch_end_hour?: number
          updated_at?: string
          user_id?: string
          work_end_hour?: number
          work_start_hour?: number
        }
        Relationships: []
      }
      message_log: {
        Row: {
          body: string
          channel: string
          client_id: string | null
          coach_id: string
          created_at: string
          event_id: string | null
          id: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          body: string
          channel?: string
          client_id?: string | null
          coach_id?: string
          created_at?: string
          event_id?: string | null
          id?: string
          kind: string
        }
        Update: {
          body?: string
          channel?: string
          client_id?: string | null
          coach_id?: string
          created_at?: string
          event_id?: string | null
          id?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_log_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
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
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "coach"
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
      app_role: ["coach"],
    },
  },
} as const
