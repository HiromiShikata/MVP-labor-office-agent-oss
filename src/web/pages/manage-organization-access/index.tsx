import { useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "../../api/api-error-message";
import type { OrganizationRecord } from "../manage-organizations/domain/organization";
import { OrganizationAccessView } from "./adapter/presentation/OrganizationAccessView";
import { replaceMemberOrganizations, replaceViewableOrganizations } from "./adapter/repository/organizationAccessRepository";
import { useOrganizationAccess } from "./adapter/repository/useOrganizationAccess";
import {
  addableOrganizations,
  selectedUserIdFromSearch,
  viewableOrganizationIds,
  withoutViewableOrganization,
  withViewableOrganization,
} from "./domain/organizationAccess";

export function ManageOrganizationAccessPage() {
  const { users, organizations, loading, failed, setOrganizations } = useOrganizationAccess();
  const [selectedUserId, setSelectedUserId] = useState<string | null>(() => selectedUserIdFromSearch(window.location.search));
  const [addingOrganizationId, setAddingOrganizationId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [addingMembershipId, setAddingMembershipId] = useState<string | null>(null);
  const organizationsReference = useRef(organizations);
  useEffect(() => {
    organizationsReference.current = organizations;
  }, [organizations]);
  const selectUser = (userId: string) => {
    setSelectedUserId(userId);
    setAddingOrganizationId(null);
    setAddingMembershipId(null);
    setSaveError(null);
    const url = new URL(window.location.href);
    url.searchParams.set("user", userId);
    window.history.replaceState({}, "", url);
  };
  const viewableIds = selectedUserId ? viewableOrganizationIds(selectedUserId, organizations) : [];
  const memberIds = selectedUserId ? organizations.filter((item) => item.memberUserIds.includes(selectedUserId)).map((item) => item.id) : [];
  const save = async (grant: "viewerUserIds" | "memberUserIds", nextIds: string[]) => {
    if (selectedUserId === null) return;
    organizationsReference.current = organizationsReference.current.map((organization): OrganizationRecord => {
      const userIds = nextIds.includes(organization.id)
        ? [...new Set([...organization[grant], selectedUserId])]
        : organization[grant].filter((id) => id !== selectedUserId);
      return { ...organization, [grant]: userIds };
    });
    try {
      if (grant === "viewerUserIds") await replaceViewableOrganizations(selectedUserId, nextIds);
      else await replaceMemberOrganizations(selectedUserId, nextIds);
    } catch (failure) {
      setSaveError(apiErrorMessage(failure, grant === "viewerUserIds" ? "閲覧できる組織を保存できません" : "所属組織を保存できません"));
      return;
    }
    setSaveError(null);
    const updatedOrganizations = organizationsReference.current.map((organization): OrganizationRecord => {
      const userIds = nextIds.includes(organization.id)
        ? [...new Set([...organization[grant], selectedUserId])]
        : organization[grant].filter((id) => id !== selectedUserId);
      return { ...organization, [grant]: userIds };
    });
    organizationsReference.current = updatedOrganizations;
    setOrganizations(updatedOrganizations);
  };
  const currentViewableIds = () => (selectedUserId ? viewableOrganizationIds(selectedUserId, organizationsReference.current) : []);
  const currentMemberIds = () =>
    selectedUserId ? organizationsReference.current.filter((item) => item.memberUserIds.includes(selectedUserId)).map((item) => item.id) : [];
  return (
    <OrganizationAccessView
      users={users}
      selectedUserId={selectedUserId}
      viewableOrganizations={organizations.filter((organization) => viewableIds.includes(organization.id))}
      addableOrganizations={selectedUserId ? addableOrganizations(selectedUserId, organizations) : []}
      affiliationNames={organizations
        .filter((organization) => selectedUserId !== null && organization.memberUserIds.includes(selectedUserId))
        .map((organization) => organization.name)}
      addingOrganizationId={addingOrganizationId}
      loading={loading}
      failed={failed}
      onSelectUser={selectUser}
      onAddingOrganizationChange={setAddingOrganizationId}
      onAddOrganization={() => {
        if (addingOrganizationId !== null) {
          void save("viewerUserIds", withViewableOrganization(currentViewableIds(), addingOrganizationId));
          setAddingOrganizationId(null);
        }
      }}
      onRemoveOrganization={(organizationId) => void save("viewerUserIds", withoutViewableOrganization(currentViewableIds(), organizationId))}
      errorMessage={saveError}
      membership={{
        granted: organizations.filter((organization) => memberIds.includes(organization.id)),
        addable: organizations.filter((organization) => !memberIds.includes(organization.id)),
        addingOrganizationId: addingMembershipId,
        onAddingOrganizationChange: setAddingMembershipId,
        onAdd: () => {
          if (addingMembershipId !== null) {
            void save("memberUserIds", withViewableOrganization(currentMemberIds(), addingMembershipId));
            setAddingMembershipId(null);
          }
        },
        onRemove: (organizationId) => void save("memberUserIds", withoutViewableOrganization(currentMemberIds(), organizationId)),
      }}
    />
  );
}
