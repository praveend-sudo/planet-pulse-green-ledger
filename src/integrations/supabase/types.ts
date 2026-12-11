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
      assignments: {
        Row: {
          entity_id: string | null
          id: string
          role_in_segment: string
          segment_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          entity_id?: string | null
          id?: string
          role_in_segment: string
          segment_id: string
          user_id: string
        }
        Update: {
          entity_id?: string | null
          id?: string
          role_in_segment?: string
          segment_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          created_at: string
          id: string
          new_value: Json | null
          old_value: Json | null
          record_id: string | null
          table_name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          record_id?: string | null
          table_name: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          record_id?: string | null
          table_name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      data_points: {
        Row: {
          comment: string | null
          entered_at: string | null
          entered_by: string | null
          entity_id: string
          id: string
          kpi_id: string
          period_id: string
          review_comment: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: string
          submitted_at: string | null
          value: number | null
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          entered_at?: string | null
          entered_by?: string | null
          entity_id: string
          id?: string
          kpi_id: string
          period_id: string
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
          submitted_at?: string | null
          value?: number | null
        }
        Update: {
          comment?: string | null
          entered_at?: string | null
          entered_by?: string | null
          entity_id?: string
          id?: string
          kpi_id?: string
          period_id?: string
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
          submitted_at?: string | null
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "data_points_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_points_kpi_id_fkey"
            columns: ["kpi_id"]
            isOneToOne: false
            referencedRelation: "kpis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_points_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      emission_factors: {
        Row: {
          id: string
          key: string
          kgco2e_per_unit: number
          name: string
          scope: number
          source: string | null
          unit: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          kgco2e_per_unit: number
          name: string
          scope: number
          source?: string | null
          unit: string
          year?: number | null
        }
        Update: {
          id?: string
          key?: string
          kgco2e_per_unit?: number
          name?: string
          scope?: number
          source?: string | null
          unit?: string
          year?: number | null
        }
        Relationships: []
      }
      entities: {
        Row: {
          active: boolean
          code: string
          id: string
          name: string
          region: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          id?: string
          name: string
          region?: string | null
          type: string
        }
        Update: {
          active?: boolean
          code?: string
          id?: string
          name?: string
          region?: string | null
          type?: string
        }
        Relationships: []
      }
      evidence_files: {
        Row: {
          data_point_id: string | null
          file_name: string
          green_loan_id: string | null
          id: string
          storage_path: string
          uploaded_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          data_point_id?: string | null
          file_name: string
          green_loan_id?: string | null
          id?: string
          storage_path: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          data_point_id?: string | null
          file_name?: string
          green_loan_id?: string | null
          id?: string
          storage_path?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "evidence_files_data_point_id_fkey"
            columns: ["data_point_id"]
            isOneToOne: false
            referencedRelation: "data_points"
            referencedColumns: ["id"]
          },
        ]
      }
      green_loans: {
        Row: {
          amount_granted_lkr_mn: number
          borrower: string
          created_at: string
          eligibility: string
          grant_date: string | null
          id: string
          loan_ref: string
          outstanding_lkr_mn: number
          period_id: string
          purpose: string | null
          review_comment: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sector: string | null
          status: string
          tagged_by: string | null
          taxonomy_category: string | null
        }
        ComputedFields: never
        Insert: {
          amount_granted_lkr_mn?: number
          borrower: string
          created_at?: string
          eligibility?: string
          grant_date?: string | null
          id?: string
          loan_ref: string
          outstanding_lkr_mn?: number
          period_id: string
          purpose?: string | null
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sector?: string | null
          status?: string
          tagged_by?: string | null
          taxonomy_category?: string | null
        }
        Update: {
          amount_granted_lkr_mn?: number
          borrower?: string
          created_at?: string
          eligibility?: string
          grant_date?: string | null
          id?: string
          loan_ref?: string
          outstanding_lkr_mn?: number
          period_id?: string
          purpose?: string | null
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sector?: string | null
          status?: string
          tagged_by?: string | null
          taxonomy_category?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "green_loans_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      kpis: {
        Row: {
          active: boolean
          aggregation: string
          code: string
          entry_level: string
          framework_mapping: string | null
          frequency: string
          guidance_example: string | null
          guidance_what: string | null
          guidance_where: string | null
          id: string
          max_value: number | null
          min_value: number | null
          name: string
          pillar: string
          segment_id: string | null
          unit: string
          variance_threshold_pct: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          aggregation?: string
          code: string
          entry_level: string
          framework_mapping?: string | null
          frequency?: string
          guidance_example?: string | null
          guidance_what?: string | null
          guidance_where?: string | null
          id?: string
          max_value?: number | null
          min_value?: number | null
          name: string
          pillar: string
          segment_id?: string | null
          unit: string
          variance_threshold_pct?: number
        }
        Update: {
          active?: boolean
          aggregation?: string
          code?: string
          entry_level?: string
          framework_mapping?: string | null
          frequency?: string
          guidance_example?: string | null
          guidance_what?: string | null
          guidance_where?: string | null
          id?: string
          max_value?: number | null
          min_value?: number | null
          name?: string
          pillar?: string
          segment_id?: string | null
          unit?: string
          variance_threshold_pct?: number
        }
        Relationships: [
          {
            foreignKeyName: "kpis_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      organisations: {
        Row: {
          created_at: string
          currency: string
          fiscal_year_start: string
          id: string
          name: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          fiscal_year_start?: string
          id?: string
          name: string
          timezone?: string
        }
        Update: {
          created_at?: string
          currency?: string
          fiscal_year_start?: string
          id?: string
          name?: string
          timezone?: string
        }
        Relationships: []
      }
      periods: {
        Row: {
          due_date: string | null
          end_date: string
          id: string
          label: string
          start_date: string
          status: string
        }
        ComputedFields: never
        Insert: {
          due_date?: string | null
          end_date: string
          id?: string
          label: string
          start_date: string
          status?: string
        }
        Update: {
          due_date?: string | null
          end_date?: string
          id?: string
          label?: string
          start_date?: string
          status?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          created_at: string
          email: string | null
          full_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email?: string | null
          full_name?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string | null
          full_name?: string
          user_id?: string
        }
        Relationships: []
      }
      report_runs: {
        Row: {
          data: Json | null
          generated_at: string
          generated_by: string | null
          id: string
          period_label: string
          report_name: string
        }
        ComputedFields: never
        Insert: {
          data?: Json | null
          generated_at?: string
          generated_by?: string | null
          id?: string
          period_label: string
          report_name: string
        }
        Update: {
          data?: Json | null
          generated_at?: string
          generated_by?: string | null
          id?: string
          period_label?: string
          report_name?: string
        }
        Relationships: []
      }
      segments: {
        Row: {
          description: string | null
          id: string
          name: string
          owner_department: string | null
          pillar: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          id?: string
          name: string
          owner_department?: string | null
          pillar: string
          sort?: number
        }
        Update: {
          description?: string | null
          id?: string
          name?: string
          owner_department?: string | null
          pillar?: string
          sort?: number
        }
        Relationships: []
      }
      taxonomy_categories: {
        Row: {
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
        }
        Update: {
          id?: string
          name?: string
        }
        Relationships: []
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
      emissions: {
        Row: {
          activity: number | null
          entity_id: string | null
          factor_name: string | null
          kgco2e_per_unit: number | null
          kpi_code: string | null
          period_id: string | null
          scope: number | null
          tco2e: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "data_points_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_points_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      colleague_ids: { Args: { _user_id: string }; Returns: string[] }
      has_any_role: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      in_green_finance: { Args: { _user_id: string }; Returns: boolean }
      is_assigned: {
        Args: {
          _entity_id: string
          _kpi_id: string
          _role: string
          _user_id: string
        }
        Returns: boolean
      }
      is_lead: { Args: { _user_id: string }; Returns: boolean }
      sync_green_kpis: { Args: { _period: string }; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "esg_head" | "data_owner" | "checker"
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
      app_role: ["admin", "esg_head", "data_owner", "checker"],
    },
  },
} as const
