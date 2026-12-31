import { Component } from "react";
import { Button } from "../../../../components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../../components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "../../../../components/ui/tabs";
import { SearchBox, StateMessage } from "../../../shared";
import type { GrantCandidateRecord, GrantCourseRecord } from "../../domain/types";

type GrantCandidateListViewProperties = {
  records: GrantCandidateRecord[];
  courses: GrantCourseRecord[];
  onGenerate: () => void;
  query?: string;
  onQueryChange?: (value: string) => void;
  activeTab?: "candidates" | "courses";
  onTabChange?: (tab: "candidates" | "courses") => void;
  showGenerateButton?: boolean;
  candidateLoading?: boolean;
  candidateError?: boolean;
  courseLoading?: boolean;
  courseError?: boolean;
};

type GrantCandidateListViewState = { activeTab: "candidates" | "courses" };

export class GrantCandidateListView extends Component<GrantCandidateListViewProperties, GrantCandidateListViewState> {
  state: GrantCandidateListViewState = { activeTab: "candidates" };

  selectTab = (tab: GrantCandidateListViewState["activeTab"]) => {
    if (this.props.activeTab === undefined) this.setState({ activeTab: tab });
    this.props.onTabChange?.(tab);
  };

  render() {
    const {
      records,
      courses,
      onGenerate,
      query = "",
      onQueryChange = () => undefined,
      showGenerateButton = false,
      candidateLoading = false,
      candidateError = false,
      courseLoading = false,
      courseError = false,
    } = this.props;
    const activeTab = this.props.activeTab ?? this.state.activeTab;
    const candidateTab = activeTab === "candidates";
    return (
      <>
        <Tabs>
          <TabsList aria-label="助成金候補の表示">
            <TabsTrigger aria-selected={candidateTab} className="px-1.5" onClick={() => this.selectTab("candidates")}>
              候補
            </TabsTrigger>
            <TabsTrigger aria-selected={!candidateTab} className="px-1.5" onClick={() => this.selectTab("courses")}>
              コース
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {candidateTab ? (
          candidateLoading ? (
            <StateMessage state="loading-state">読み込み中</StateMessage>
          ) : candidateError ? (
            <StateMessage state="error-state">助成金候補を読み込めません</StateMessage>
          ) : (
            <>
              <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-card)]">
                <Table className="table-fixed">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[183px] py-0 md:w-[487px]">顧問先 / 助成金</TableHead>
                      <TableHead className="py-0">顧問先の事実</TableHead>
                      <TableHead className="w-20 py-0">未確認の要件 (件)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {records.length === 0 ? (
                      <TableRow>
                        <TableCell className="py-10 text-center" colSpan={3} data-testid="empty-state">
                          助成金の候補はありません
                        </TableCell>
                      </TableRow>
                    ) : null}
                    {records.map((record) => (
                      <TableRow data-testid="row" key={record.id}>
                        <TableCell>
                          <div className="font-medium">{record.clientName ?? record.clientId}</div>
                          <a className="underline" href={record.sourceUrl}>
                            {record.courseName}
                            <span className="sr-only"> {record.sourceUrl}</span>
                          </a>
                        </TableCell>
                        <TableCell>{record.basis.join("、")}</TableCell>
                        <TableCell>{record.unconfirmedRequirementCount}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {records.length === 0 && showGenerateButton ? (
                <Button className="mt-4" onClick={onGenerate}>
                  候補を作成
                </Button>
              ) : null}
            </>
          )
        ) : (
          <>
            {courseLoading ? <StateMessage state="loading-state">読み込み中</StateMessage> : null}
            {courseError ? <StateMessage state="error-state">助成金コースを読み込めません</StateMessage> : null}
            {!courseLoading && !courseError ? (
              <>
                <SearchBox value={query} onChange={onQueryChange} />
                <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-card)]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>助成金コース</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {courses.length === 0 ? (
                        <TableRow>
                          <TableCell className="py-10 text-center" data-testid="empty-state">
                            助成金コースはありません
                          </TableCell>
                        </TableRow>
                      ) : null}
                      {courses.map((course) => (
                        <TableRow data-testid="row" key={course.id}>
                          <TableCell>
                            <a className="underline" href={course.sourceUrl}>
                              {course.name}
                            </a>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : null}
          </>
        )}
      </>
    );
  }
}
