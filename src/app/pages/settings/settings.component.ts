import { TableEmptyComponent } from '@/app/components/table-empty/table-empty.component';
import { TableLoadingComponent } from '@/app/components/table-loading/table-loading.component';
import { TableSortComponent } from '@/app/components/table-sort/table-sort.component';
import { TableSort, sortTableRows } from '@/app/utils/table-sort';
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  inject,
  OnInit,
  ViewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { TranslateModule } from '@ngx-translate/core';
import { environment } from '@/environments/environment';
import { HttpResult } from '@/app/types/httpResult';
import { AuthService } from '@/app/services/auth.service';
import {
  PasswordFieldImports,
  PasswordVisibilityDirective,
} from '@/app/components/password-field/password-field.component';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardComponent } from '@/shared/components/card';
import { ZardInputComponent } from '@/shared/components/input';
import { ZardTableImports } from '@/shared/components/table/table.imports';
import { AuditLogComponent } from './audit-log/audit-log.component';
import { CheckinScheduleComponent } from './checkin-schedule/checkin-schedule.component';
import { GeneralSettingsComponent } from './general-settings/general-settings.component';
import { VisitorBadgesComponent } from './visitor-badges/visitor-badges.component';
import { CanDeactivateFn } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLink, lucidePencil, lucideUndo2, lucideUnlink } from '@ng-icons/lucide';
import { catchError, map, of, Subject, switchMap, timer } from 'rxjs';
import { Member } from '@/app/interfaces/member';
import { MemberService } from '@/app/services/member.service';
import { MemberNamePipe } from '@/app/pipes/member-name.pipe';
import { MemberPhotoPipe } from '@/app/pipes/member-photo.pipe';

type Role = 'admin' | 'intern' | 'volunteer' | 'checkin';
interface Policy {
  role: Role;
  active: boolean;
  permissions: Record<string, boolean>;
}
/** The member linked to an account, as `member` in the rows of GET /api/settings/users. */
interface LinkedMember {
  registrationNumber: number;
  firstName: string;
  lastName: string | null;
  /** URL path of the photo (`/uploads/<file>`), or `null` without a photo. */
  photoUrl: string | null;
}
interface Account {
  createdAt?: string;
  id: number;
  username: string;
  email: string;
  role: Role;
  active: boolean;
  /** The linked member; `null` or absent: the account has no link. */
  member?: LinkedMember | null;
}
/** What the Member cell of an account shows. */
type MemberLinkState = 'none' | 'linked' | 'changed' | 'removed';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    TableEmptyComponent,
    TableLoadingComponent,
    TableSortComponent,
    CommonModule,
    FormsModule,
    TranslateModule,
    PasswordFieldImports,
    ZardButtonComponent,
    ZardCardComponent,
    ZardInputComponent,
    ZardTableImports,
    AuditLogComponent,
    CheckinScheduleComponent,
    GeneralSettingsComponent,
    NgIcon,
    MemberNamePipe,
    MemberPhotoPipe,
    VisitorBadgesComponent,
  ],
  viewProviders: [provideIcons({ lucideLink, lucidePencil, lucideUndo2, lucideUnlink })],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.css',
})
export class SettingsComponent implements OnInit {
  private http = inject(HttpClient);
  private translate = inject(TranslateService);
  auth = inject(AuthService);
  private memberService = inject(MemberService);
  private destroyRef = inject(DestroyRef);
  private readonly passwordFields = viewChildren(PasswordVisibilityDirective);
  private url = `${environment.API_URL}/settings`;
  private savedPolicies = new Map<Role, string>();

  /**
   * Page-level tab: the general settings, roles and accounts, the visitor badges (#138), or
   * the audit log.
   */
  pageTab: 'general' | 'access' | 'badges' | 'logs' = 'general';
  /**
   * The general tab holds the check-in hours and the time zone. Both cards stay mounted
   * (hidden) while another tab is open, to keep their edits.
   */
  generalDirty = false;
  checkinDirty = false;
  roles: Role[] = ['admin', 'intern', 'volunteer', 'checkin'];
  selectedRole: Role = 'intern';
  policies: Policy[] = [];
  accounts: Account[] = [];
  accountsLoading = true;
  accountsLoadError = false;
  readonly accountSort = new TableSort();
  get sortedAccounts(): Account[] {
    return sortTableRows(this.accounts, this.accountSort, row => row.username);
  }
  sortAccounts(): void {
    this.accountSort.toggle();
  }
  readonly accountColumns = [
    'forms.username',
    'forms.email',
    'forms.role',
    'access.memberLink.column',
    'access.status',
    'access.action',
  ];
  message = '';
  error = '';
  accountError = '';
  saving = false;
  creating = false;
  /**
   * Link changes that are not saved, by account id: the new member, or `null` when the link
   * is removed. They are kept apart from `accounts`, so a reload of the list does not lose them.
   */
  private pendingLinks = new Map<number, LinkedMember | null>();
  /** The account whose member picker is open. */
  pickerAccount: Account | null = null;
  pickerSearch = '';
  pickerResults: Member[] = [];
  pickerLoadError = false;
  /** True when the last search is answered: an empty list then means "no member found". */
  pickerSearched = false;
  private readonly pickerSearch$ = new Subject<string>();
  /** The search field takes the focus when the picker opens. */
  @ViewChild('pickerInput', { read: ElementRef }) set pickerInput(
    input: ElementRef<HTMLInputElement> | undefined,
  ) {
    input?.nativeElement.focus();
  }
  readonly defaultPhoto = `${environment.FILE_URL}/user.png`;
  newAccount: { username: string; email: string; password: string; role: Role } = {
    username: '',
    email: '',
    password: '',
    role: 'volunteer',
  };

  groups = [
    {
      label: 'access.groups.profile',
      features: [['profile.edit', 'access.actions.editOwnProfile']],
    },
    { label: 'access.groups.dashboard', features: [['dashboard.view', 'access.actions.view']] },
    {
      label: 'access.groups.members',
      features: [
        ['members.view', 'access.actions.view'],
        ['members.create', 'access.actions.create'],
        ['members.update', 'access.actions.update'],
        ['members.delete', 'access.actions.delete'],
        ['members.cards', 'access.actions.cards'],
      ],
    },
    {
      label: 'access.groups.volunteers',
      features: [
        ['volunteers.view', 'access.actions.view'],
        ['volunteers.create', 'access.actions.create'],
        ['volunteers.update', 'access.actions.update'],
        ['volunteers.delete', 'access.actions.delete'],
        ['volunteers.certificate', 'access.actions.certificate'],
      ],
    },
    {
      label: 'access.groups.activities',
      features: [
        ['activities.view', 'access.actions.view'],
        ['activities.create', 'access.actions.create'],
        ['activities.update', 'access.actions.update'],
        ['activities.delete', 'access.actions.delete'],
      ],
    },
    {
      label: 'access.groups.checkins',
      features: [
        ['checkins.create', 'access.actions.create'],
        ['checkins.view', 'access.actions.history'],
        ['checkins.delete', 'access.actions.delete'],
        ['checkins.verify', 'access.actions.verify'],
      ],
    },
    {
      label: 'access.groups.books',
      features: [
        ['books.view', 'access.actions.view'],
        ['books.create', 'access.actions.create'],
        ['books.update', 'access.actions.update'],
      ],
    },
    {
      label: 'access.groups.visitors',
      features: [['visitors.badges', 'access.actions.manageBadges']],
    },
    { label: 'access.groups.settings', features: [['settings.manage', 'access.actions.manage']] },
  ];

  get selectedPolicy(): Policy | undefined {
    return this.policies.find(policy => policy.role === this.selectedRole);
  }

  isRoleDirty(role: Role): boolean {
    const policy = this.policies.find(item => item.role === role);
    return (
      !!policy &&
      this.savedPolicies.has(role) &&
      this.savedPolicies.get(role) !== this.policyState(policy)
    );
  }

  get hasUnsavedChanges(): boolean {
    return (
      this.generalDirty || this.checkinDirty || this.roles.some(role => this.isRoleDirty(role))
    );
  }

  get generalTabDirty(): boolean {
    return this.generalDirty || this.checkinDirty;
  }

  canLeave(): boolean {
    return (
      !this.hasUnsavedChanges || window.confirm(this.translate.instant('access.unsavedConfirm'))
    );
  }

  @HostListener('window:beforeunload', ['$event'])
  warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  private policyState(policy: Policy): string {
    return JSON.stringify({ active: policy.active, permissions: policy.permissions });
  }

  featureChanged(policy: Policy, feature: string): void {
    const permissions = policy.permissions;
    if (feature === 'members.cards' && permissions[feature]) permissions['members.view'] = true;
    if (feature === 'volunteers.certificate' && permissions[feature]) {
      permissions['volunteers.view'] = true;
    }
    if (feature === 'checkins.create' && permissions[feature])
      permissions['activities.view'] = true;
    if ((feature === 'books.create' || feature === 'books.update') && permissions[feature]) {
      permissions['books.view'] = true;
    }
    if (feature === 'members.view' && !permissions[feature]) permissions['members.cards'] = false;
    if (feature === 'volunteers.view' && !permissions[feature]) {
      permissions['volunteers.certificate'] = false;
    }
    if (feature === 'activities.view' && !permissions[feature]) {
      permissions['checkins.create'] = false;
    }
    if (feature === 'books.view' && !permissions[feature]) {
      permissions['books.create'] = false;
      permissions['books.update'] = false;
    }
  }

  ngOnInit(): void {
    this.reload();
    this.pickerSearch$
      .pipe(
        switchMap(value => {
          this.pickerResults = [];
          this.pickerLoadError = false;
          this.pickerSearched = false;
          const search = value.trim();
          if (!search) return of(null);
          return timer(300).pipe(
            switchMap(() => this.memberService.getMembersPage({ offset: 0, limit: 20, search })),
            map(result => (result.success ? result.data : [])),
            catchError(() => {
              this.pickerLoadError = true;
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(members => {
        if (!members) return;
        this.pickerResults = members;
        this.pickerSearched = true;
      });
  }

  /** The state of the Member cell: the saved link, or the change that is not saved. */
  linkState(account: Account): MemberLinkState {
    if (!this.pendingLinks.has(account.id)) return account.member ? 'linked' : 'none';
    return this.pendingLinks.get(account.id) ? 'changed' : 'removed';
  }

  /** The member that the cell shows: the new one while a change is not saved. */
  shownMember(account: Account): LinkedMember | null {
    return this.pendingLinks.get(account.id) ?? account.member ?? null;
  }

  /** The photo of a linked member as a file URL; `null` gives the default avatar. */
  photoSrc(member: LinkedMember): string | null {
    if (!member.photoUrl) return null;
    return `${environment.FILE_URL}/${member.photoUrl.replace(/^\/uploads\//, '')}`;
  }

  onPhotoError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.onerror = null;
    img.src = this.defaultPhoto;
  }

  openPicker(account: Account): void {
    this.pickerAccount = account;
    this.pickerSearch = '';
    this.pickerSearch$.next('');
  }

  closePicker(): void {
    this.pickerAccount = null;
    this.pickerSearch$.next('');
  }

  @HostListener('document:keydown.escape')
  closePickerOnEscape(): void {
    if (this.pickerAccount) this.closePicker();
  }

  /** A press outside the panel of the picker closes it with no change. */
  @HostListener('document:mousedown', ['$event'])
  closePickerOnOutsidePress(event: Event): void {
    if (this.pickerAccount && !(event.target as Element | null)?.closest('.member-picker')) {
      this.closePicker();
    }
  }

  searchPicker(value: string): void {
    this.pickerSearch = value;
    this.pickerSearch$.next(value);
  }

  /** The username of another account that this member is linked to, from the users list. */
  linkedElsewhere(member: Member): string | null {
    const other = this.accounts.find(
      account =>
        account.id !== this.pickerAccount?.id &&
        account.member?.registrationNumber === member.registrationNumber,
    );
    return other ? other.username : null;
  }

  selectMember(member: Member): void {
    const account = this.pickerAccount;
    if (!account || member.registrationNumber == null || this.linkedElsewhere(member)) return;
    if (account.member?.registrationNumber === member.registrationNumber) {
      // The saved member again: nothing to save.
      this.pendingLinks.delete(account.id);
    } else {
      this.pendingLinks.set(account.id, {
        registrationNumber: member.registrationNumber,
        firstName: member.firstName,
        lastName: member.lastName,
        photoUrl: member.profileImage ? `/uploads/${member.profileImage}` : null,
      });
    }
    this.closePicker();
  }

  removeLink(account: Account): void {
    if (account.member) this.pendingLinks.set(account.id, null);
    else this.pendingLinks.delete(account.id);
  }

  /** Restores the saved link. */
  undoLink(account: Account): void {
    this.pendingLinks.delete(account.id);
  }

  reload(): void {
    this.loadPolicies();
    this.loadAccounts();
  }

  private loadPolicies(): void {
    this.http.get<HttpResult<Policy[]>>(`${this.url}/roles`).subscribe({
      next: result => {
        this.policies = result.data;
        this.savedPolicies = new Map(
          result.data.map(policy => [policy.role, this.policyState(policy)]),
        );
      },
      error: error => this.fail(error),
    });
  }

  loadAccounts(): void {
    this.accountsLoading = true;
    this.accountsLoadError = false;
    this.http.get<HttpResult<Account[]>>(`${this.url}/users`).subscribe({
      next: result => {
        this.accounts = result.data;
        this.accountsLoading = false;
        this.accountsLoadError = !result.success;
      },
      error: error => {
        this.accountsLoading = false;
        this.accountsLoadError = true;
        this.fail(error);
      },
    });
  }

  savePolicy(): void {
    const policy = this.selectedPolicy;
    if (!policy) return;
    this.saving = true;
    this.http
      .put<HttpResult<Policy>>(`${this.url}/roles/${policy.role}`, {
        active: policy.active,
        permissions: policy.permissions,
      })
      .subscribe({
        next: result => {
          this.policies = this.policies.map(item =>
            item.role === policy.role ? result.data : item,
          );
          this.savedPolicies.set(policy.role, this.policyState(result.data));
          this.saving = false;
          this.message = 'access.saved';
          this.error = '';
          if (policy.role === this.auth.user?.role) this.auth.verifyToken().subscribe();
        },
        error: error => {
          this.saving = false;
          this.fail(error);
        },
      });
  }

  saveAccount(account: Account): void {
    this.http
      .put<HttpResult<Account>>(`${this.url}/users/${account.id}`, {
        role: account.role,
        active: account.active,
        memberId: this.shownMemberId(account),
      })
      .subscribe({
        next: result => {
          Object.assign(account, result.data);
          this.pendingLinks.delete(account.id);
          this.message = 'access.saved';
          this.error = '';
        },
        error: error => {
          this.fail(error);
          this.loadAccounts();
        },
      });
  }

  /** `memberId` of the save: the pending change, else the saved link. `null`: no link. */
  private shownMemberId(account: Account): number | null {
    if (this.linkState(account) === 'removed') return null;
    return this.shownMember(account)?.registrationNumber ?? null;
  }

  createAccount(form: NgForm): void {
    this.creating = true;
    this.accountError = '';
    this.message = '';
    this.http
      .post<HttpResult<Account>>(`${environment.API_URL}/auth/register`, this.newAccount)
      .subscribe({
        next: (result: HttpResult<Account>) => {
          this.creating = false;
          this.message = 'access.created';
          this.error = '';
          this.newAccount = { username: '', email: '', password: '', role: 'volunteer' };
          form.resetForm(this.newAccount);
          this.passwordFields().forEach(field => field.hide());
          // this.loadAccounts();
          this.accounts.push(result.data);
        },
        error: error => {
          this.creating = false;
          this.accountError = error.error?.message || this.translate.instant('access.createError');
        },
      });
  }

  private fail(error: { error?: { message?: string } }): void {
    this.message = '';
    this.error = error.error?.message || 'Unable to save changes';
  }
}

export const canDeactivateSettings: CanDeactivateFn<SettingsComponent> = component =>
  component.canLeave();
