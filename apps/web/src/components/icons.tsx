/**
 * The one icon set (Hugeicons Free), wrapped so screens import named React
 * components and never pass icon data around.
 */
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import {
  Add01Icon,
  Alert02Icon,
  Analytics01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Building03Icon,
  Calendar03Icon,
  Cancel01Icon,
  CheckListIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Coins01Icon,
  Copy01Icon,
  CreditCardIcon,
  Delete02Icon,
  DocumentValidationIcon,
  Download04Icon,
  Edit02Icon,
  FileAttachmentIcon,
  Home01Icon,
  Image01Icon,
  InformationCircleIcon,
  Invoice01Icon,
  LinkSquare02Icon,
  Location01Icon,
  LockIcon,
  Logout01Icon,
  Menu01Icon,
  Money03Icon,
  Moon02Icon,
  MoreHorizontalIcon,
  Note01Icon,
  PieChartIcon,
  QrCodeIcon,
  ReceiptDollarIcon,
  ScanIcon,
  Search01Icon,
  Settings02Icon,
  Share08Icon,
  Shield01Icon,
  SparklesIcon,
  Sun03Icon,
  Task01Icon,
  Ticket01Icon,
  Tick02Icon,
  Upload04Icon,
  UserAdd01Icon,
  UserGroupIcon,
  Wallet01Icon,
  WhatsappIcon,
} from '@hugeicons/core-free-icons';

type Props = { className?: string; size?: number; strokeWidth?: number; 'aria-hidden'?: boolean };

function make(icon: IconSvgElement, name: string) {
  const C = ({ className, size = 20, strokeWidth = 1.8, ...rest }: Props) => (
    <HugeiconsIcon
      icon={icon}
      size={size}
      strokeWidth={strokeWidth}
      className={className}
      aria-hidden={rest['aria-hidden'] ?? true}
    />
  );
  C.displayName = name;
  return C;
}

export const AddIcon = make(Add01Icon, 'AddIcon');
export const AlertIcon = make(Alert02Icon, 'AlertIcon');
export const AnalyticsIcon = make(Analytics01Icon, 'AnalyticsIcon');
export const ArrowLeftIcon = make(ArrowLeft01Icon, 'ArrowLeftIcon');
export const ArrowRightIcon = make(ArrowRight01Icon, 'ArrowRightIcon');
export const BuildingIcon = make(Building03Icon, 'BuildingIcon');
export const CalendarIcon = make(Calendar03Icon, 'CalendarIcon');
export const CloseIcon = make(Cancel01Icon, 'CloseIcon');
export const ChecklistIcon = make(CheckListIcon, 'ChecklistIcon');
export const CheckCircleIcon = make(CheckmarkCircle02Icon, 'CheckCircleIcon');
export const ClockIcon = make(Clock01Icon, 'ClockIcon');
export const CoinsIcon = make(Coins01Icon, 'CoinsIcon');
export const CopyIcon = make(Copy01Icon, 'CopyIcon');
export const CardIcon = make(CreditCardIcon, 'CardIcon');
export const DeleteIcon = make(Delete02Icon, 'DeleteIcon');
export const ReportIcon = make(DocumentValidationIcon, 'ReportIcon');
export const DownloadIcon = make(Download04Icon, 'DownloadIcon');
export const EditIcon = make(Edit02Icon, 'EditIcon');
export const AttachmentIcon = make(FileAttachmentIcon, 'AttachmentIcon');
export const HomeIcon = make(Home01Icon, 'HomeIcon');
export const ImageIcon = make(Image01Icon, 'ImageIcon');
export const InfoIcon = make(InformationCircleIcon, 'InfoIcon');
export const InvoiceIcon = make(Invoice01Icon, 'InvoiceIcon');
export const ExternalIcon = make(LinkSquare02Icon, 'ExternalIcon');
export const LocationIcon = make(Location01Icon, 'LocationIcon');
export const LockIconC = make(LockIcon, 'LockIcon');
export const LogoutIcon = make(Logout01Icon, 'LogoutIcon');
export const MenuIcon = make(Menu01Icon, 'MenuIcon');
export const MoneyIcon = make(Money03Icon, 'MoneyIcon');
export const MoonIcon = make(Moon02Icon, 'MoonIcon');
export const MoreIcon = make(MoreHorizontalIcon, 'MoreIcon');
export const NoteIcon = make(Note01Icon, 'NoteIcon');
export const PieIcon = make(PieChartIcon, 'PieIcon');
export const QrIcon = make(QrCodeIcon, 'QrIcon');
export const ReceiptIcon = make(ReceiptDollarIcon, 'ReceiptIcon');
export const ScanIconC = make(ScanIcon, 'ScanIcon');
export const SearchIcon = make(Search01Icon, 'SearchIcon');
export const SettingsIcon = make(Settings02Icon, 'SettingsIcon');
export const ShareIcon = make(Share08Icon, 'ShareIcon');
export const ShieldIcon = make(Shield01Icon, 'ShieldIcon');
export const SparkIcon = make(SparklesIcon, 'SparkIcon');
export const SunIcon = make(Sun03Icon, 'SunIcon');
export const TaskIcon = make(Task01Icon, 'TaskIcon');
export const TicketIcon = make(Ticket01Icon, 'TicketIcon');
export const TickIcon = make(Tick02Icon, 'TickIcon');
export const UploadIcon = make(Upload04Icon, 'UploadIcon');
export const UserAddIcon = make(UserAdd01Icon, 'UserAddIcon');
export const UsersIcon = make(UserGroupIcon, 'UsersIcon');
export const WalletIcon = make(Wallet01Icon, 'WalletIcon');
export const WhatsappIconC = make(WhatsappIcon, 'WhatsappIcon');
