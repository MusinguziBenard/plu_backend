// models/Advert.ts — BUBU (Buy Uganda Build Uganda) promotional banners
import {
  Table,
  Column,
  Model,
  CreatedAt,
  UpdatedAt,
  DataType,
  Default,
  AllowNull,
  ForeignKey,
  BelongsTo,
} from 'sequelize-typescript'
import { User } from './User'

@Table({ tableName: 'adverts' })
export class Advert extends Model {
  @Column({
    type: DataType.UUID,
    defaultValue: DataType.UUIDV4,
    primaryKey: true,
  })
  id!: string

  @AllowNull(false)
  @Column(DataType.STRING(200))
  title!: string

  @Column(DataType.TEXT)
  description?: string

  /** Banner / hero image URL (uploaded via /api/upload) */
  @AllowNull(false)
  @Column(DataType.TEXT)
  image_url!: string

  /** Optional deep-link or external URL when user taps the banner / action button */
  @Column(DataType.TEXT)
  link_url?: string

  /**
   * Optional CTA button label on the banner.
   * Examples: "Visit", "Download", "Apply", "Learn more", "Get app"
   * Leave null/empty for image-only banners (tap still uses link_url if set).
   */
  @Column(DataType.STRING(40))
  action_label?: string

  @Default('product')
  @Column(DataType.ENUM('app', 'software', 'product', 'service', 'other'))
  product_type!: 'app' | 'software' | 'product' | 'service' | 'other'

  /** BUBU campaign label — always "BUBU" for this feature, kept for future campaigns */
  @Default('BUBU')
  @Column(DataType.STRING(50))
  campaign!: string

  @Default(true)
  @Column
  is_active!: boolean

  /** Higher number = shown first / more prominent */
  @Default(0)
  @Column(DataType.INTEGER)
  priority!: number

  @Column(DataType.DATE)
  starts_at?: Date

  @Column(DataType.DATE)
  ends_at?: Date

  @Default(0)
  @Column(DataType.INTEGER)
  click_count!: number

  @Default(0)
  @Column(DataType.INTEGER)
  impression_count!: number

  @ForeignKey(() => User)
  @Column(DataType.UUID)
  created_by!: string

  @BelongsTo(() => User, { foreignKey: 'created_by', onDelete: 'SET NULL' })
  creator?: User

  @CreatedAt
  created_at!: Date

  @UpdatedAt
  updated_at!: Date
}
